import { addDays, isoWeekday, localDateKey, weekKeyFor, zonedToUtc } from '../rules';
import { invalidInput } from './errors';
import { READY_DELAY_MS } from './types';
import type { PeriodPart, PeriodPolicy, ReportingPolicy } from './types';
import { requireMonthKey, requireWeekKey } from './validate';

export const MAX_PARTS = 160;
const MS_DAY = 86_400_000;

function checkPolicy(p: PeriodPolicy): void {
  const d = p.workweekStartDay;
  if (!Number.isSafeInteger(d) || d < 1 || d > 7)
    throw invalidInput('workweekStartDay must be 1 to 7.');
}

/** The local date on which the workweek that holds `dateKey` starts. */
function weekStartOf(dateKey: string, startDay: number): string {
  return addDays(dateKey, -((isoWeekday(dateKey) - startDay + 7) % 7));
}

/** Cuts one workweek (its first local date) into one or two parts at a month end. */
function partsOfWeek(weekStart: string, policy: PeriodPolicy): PeriodPart[] {
  const days = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));
  const months = [...new Set(days.map((d) => d.slice(0, 7)))];
  return months.map((monthKey) => {
    const mine = days.filter((d) => d.startsWith(monthKey));
    const startDate = mine[0] as string;
    const endDate = mine[mine.length - 1] as string;
    const next = addDays(endDate, 1);
    const startsAt = zonedToUtc(startDate, 0, policy.timeZone);
    return {
      weekKey: weekKeyFor(startsAt, policy.timeZone, policy.workweekStartDay),
      monthKey,
      startsAt: new Date(startsAt).toISOString(),
      endsAt: new Date(zonedToUtc(next, 0, policy.timeZone)).toISOString(),
      startDate,
      endDate,
      closesMonth: next.slice(0, 7) !== monthKey,
    };
  });
}

/**
 * The summary parts that touch `[fromMs, toMs)`: workweeks from the organization's
 * `workweekStartDay` (never a fixed day), cut where a month ends in the organization's zone
 * (P-50). The ledger week of the 20-hour rule is NOT cut by this and never calls it.
 */
// @rule R-RPT-001
export function summaryPeriods(
  policy: PeriodPolicy,
  range: { readonly fromMs: number; readonly toMs: number },
): PeriodPart[] {
  checkPolicy(policy);
  const { fromMs, toMs } = range;
  if (!Number.isSafeInteger(fromMs) || !Number.isSafeInteger(toMs) || toMs <= fromMs)
    throw invalidInput('The range is not valid.');
  if (toMs - fromMs > MAX_PARTS * 7 * MS_DAY) throw invalidInput('The range is too long.');
  const out: PeriodPart[] = [];
  let ws = weekStartOf(localDateKey(fromMs, policy.timeZone), policy.workweekStartDay);
  while (zonedToUtc(ws, 0, policy.timeZone) < toMs) {
    for (const part of partsOfWeek(ws, policy)) {
      if (Date.parse(part.endsAt) > fromMs && Date.parse(part.startsAt) < toMs) out.push(part);
    }
    ws = addDays(ws, 7);
  }
  return out;
}

/** The local date on which the workweek with this key starts, for the given start day. */
export function weekStartDate(weekKey: string, startDay: number): string {
  const [y, w] = requireWeekKey(weekKey).split('-W').map(Number) as [number, number];
  const jan4 = Date.UTC(y, 0, 4);
  const mondayOfWeek1 = jan4 - ((new Date(jan4).getUTCDay() || 7) - 1) * MS_DAY;
  const monday = new Date(mondayOfWeek1 + (w - 1) * 7 * MS_DAY).toISOString().slice(0, 10);
  return addDays(monday, -((8 - startDay) % 7));
}

/** One part by its keys, for a week that exists and a month that the week touches. */
export function periodPart(policy: PeriodPolicy, weekKey: string, monthKey: string): PeriodPart {
  checkPolicy(policy);
  requireMonthKey(monthKey);
  const found = partsOfWeek(weekStartDate(weekKey, policy.workweekStartDay), policy).find(
    (p) => p.monthKey === monthKey,
  );
  if (found === undefined) throw invalidInput('That week has no part in that month.');
  return found;
}

/**
 * When the part's summary is ready: the part closes, plus 24 hours for a host to confirm
 * (R13-6). A month-end part is therefore ready at the start of the 2nd. The worker's own deadline
 * (`timesheetDeadlineDay`) does not move it: workers have their punch notes from the end of each
 * shift; what ready time must beat is the approver's deadline (T-60).
 */
// @rule R-RPT-015
export function partReadyAt(part: PeriodPart): number {
  return Date.parse(part.endsAt) + READY_DELAY_MS;
}

/**
 * The end of the approver's deadline day in the month after a month-end part, or null for a part
 * that does not end its month. A month-end part must be ready before it (R-RPT-017).
 */
// @rule R-RPT-017
export function approverDeadlineAt(
  part: PeriodPart,
  policy: PeriodPolicy & ReportingPolicy,
): number | null {
  if (!part.closesMonth) return null;
  const day = String(policy.approverDeadlineDay).padStart(2, '0');
  const next = addDays(part.endDate, 1).slice(0, 7);
  return zonedToUtc(`${next}-${day}`, 1440, policy.timeZone);
}

/**
 * Fails closed when a month-end part would be ready after the approver's deadline (R-RPT-017).
 * Validated settings cannot do this; the check stands in case a stored setting is not validated.
 */
// @rule R-RPT-017
export function requireReadyBeforeApprover(
  part: PeriodPart,
  policy: PeriodPolicy & ReportingPolicy,
): void {
  const deadline = approverDeadlineAt(part, policy);
  if (deadline !== null && partReadyAt(part) >= deadline)
    throw invalidInput('The summary would be ready after the approver deadline.');
}
