import { weekKeyFor } from '../rules';
import { recordInvalid } from './errors';
import { loadReportingEnv } from './policy';
import type { EventLister, ReportScope } from './ports';
import { aggregateRead, allEvents, checkReportInput, eventPage } from './report-common';
import type { ReportPage } from './report-common';
import type { ReadResult } from './trail';
import { asRecord, instantOf } from './validate';

const FORECAST_CAP = 400;
const NOT_FILLED = new Set(['open', 'closed', 'cancelled']);

export interface CoverageRow {
  readonly eventId: string;
  readonly startsAt: string;
  readonly requiredSlots: number;
  readonly filledSlots: number;
  readonly openSlots: number;
}

export interface UnitReportDeps {
  readonly events: EventLister;
  readonly notice: string;
}

interface EventFacts {
  readonly id: string;
  readonly startsAt: number;
  readonly requiredSlots: number;
  readonly creditMinutes: number;
}

async function loadEvent(scope: ReportScope, unitPath: string, id: string) {
  const d = asRecord(await scope.tx.get<unknown>(`${unitPath}/events/${id}`));
  const at = instantOf(d?.['startsAt']);
  const ok =
    d !== undefined &&
    at !== undefined &&
    Number.isSafeInteger(d['requiredSlots']) &&
    Number.isSafeInteger(d['creditMinutes']);
  if (!ok) throw recordInvalid('event');
  if (d['status'] === 'cancelled') return undefined;
  const e: EventFacts = {
    id,
    startsAt: at,
    requiredSlots: d['requiredSlots'] as number,
    creditMinutes: d['creditMinutes'] as number,
  };
  return e;
}

/**
 * Per event in a range: the slots it needs, how many are taken and how many are open. No person
 * is read, so the audit entry has no subject. A unit admin of the unit only (R-RPT-014).
 */
// @rule R-EXM-023
export function coverage(
  rawCtx: unknown,
  rawInput: unknown,
  scope: ReportScope,
  deps: UnitReportDeps,
): Promise<ReadResult<ReportPage<CoverageRow>>> {
  const input = checkReportInput(rawInput);
  return aggregateRead(rawCtx, input, scope, 'coverage', async () => {
    const page = await eventPage(deps.events, input);
    const rows: CoverageRow[] = [];
    for (const id of page.ids) {
      const e = await loadEvent(scope, input.unitPath, id);
      if (e === undefined) continue;
      const slots = await scope.tx.list<{ state?: unknown }>(
        `${input.unitPath}/events/${id}/slots`,
      );
      const filled = slots.filter(
        (s) => typeof s.data.state === 'string' && !NOT_FILLED.has(s.data.state),
      ).length;
      rows.push({
        eventId: id,
        startsAt: new Date(e.startsAt).toISOString(),
        requiredSlots: e.requiredSlots,
        filledSlots: filled,
        openSlots: Math.max(0, e.requiredSlots - filled),
      });
    }
    return { notice: deps.notice, rows, next: page.next ?? null };
  });
}

export interface ForecastRow {
  /** The 20-hour ledger week (never cut at a month end). */
  readonly weekKey: string;
  readonly events: number;
  readonly slots: number;
  readonly slotMinutes: number;
  readonly capacityMinutes: number;
  readonly shortfallMinutes: number;
}

async function capacityMinutes(
  scope: ReportScope,
  unitPath: string,
  hard: number,
): Promise<number> {
  const listed = await scope.tx.listPage<Record<string, unknown>>(`${unitPath}/memberships`, {
    limit: 500,
  });
  return listed
    .filter(
      (m) =>
        m.data['active'] === true &&
        Array.isArray(m.data['roles']) &&
        m.data['roles'].includes('worker'),
    )
    .reduce((sum, m) => {
      const grading = m.data['defaultGradingMinutesPerWeek'];
      return sum + Math.max(0, hard - (typeof grading === 'number' ? grading : 0));
    }, 0);
}

/**
 * Per ledger week in a range: events, slots and slot minutes against the unit's workers' default
 * capacity (the hard weekly limit less each worker's default grading time; per-week overrides are
 * not counted). Weeks are the 20-hour ledger weeks, from `workweekStartDay` (R-RPT-002).
 */
// @rule R-EXM-024
// @rule R-RPT-002
export function forecast(
  rawCtx: unknown,
  rawInput: unknown,
  scope: ReportScope,
  deps: UnitReportDeps,
): Promise<ReadResult<ReportPage<ForecastRow>>> {
  const input = checkReportInput(rawInput);
  return aggregateRead(rawCtx, input, scope, 'forecast', async (ctx) => {
    const env = await loadReportingEnv(scope.tx, ctx.orgId);
    const ids = await allEvents(deps.events, input, FORECAST_CAP);
    const cap = await capacityMinutes(scope, input.unitPath, env.orgPolicy.hardWorkWeeklyMinutes);
    const weeks = new Map<string, { events: number; slots: number; minutes: number }>();
    for (const id of ids) {
      const e = await loadEvent(scope, input.unitPath, id);
      if (e === undefined) continue;
      const key = weekKeyFor(e.startsAt, env.timeZone, env.workweekStartDay);
      const w = weeks.get(key) ?? { events: 0, slots: 0, minutes: 0 };
      weeks.set(key, {
        events: w.events + 1,
        slots: w.slots + e.requiredSlots,
        minutes: w.minutes + e.requiredSlots * e.creditMinutes,
      });
    }
    const rows = [...weeks.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([weekKey, w]) => ({
        weekKey,
        events: w.events,
        slots: w.slots,
        slotMinutes: w.minutes,
        capacityMinutes: cap,
        shortfallMinutes: Math.max(0, w.minutes - cap),
      }));
    return { notice: deps.notice, rows, next: null };
  });
}
