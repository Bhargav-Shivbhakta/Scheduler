import { endExclusive } from '../access-time';
import { addDays, mondayOfKey, weekKeyOf } from '../week';
import type { PersonSummary, SummaryRow, WeeklySummary, Input, UnitTotal } from '../types';
import { MS_HOUR, fmtDate } from './admin-time';
import { disclose, fail, record, refuseInTrial, requireRole, requireUnit } from './admin-guard';
import type { MockState } from './state';

const NAMES =
  'Avery Blake Casey Devon Eden Flynn Gray Harper Indy Jules Kit Lane Morgan Nova Oak Pat Quinn Reese Sage Tate'.split(
    ' ',
  );
const LAST = 'Quinn Rowan Lark Marsh Pike Fenn Vale Dune Moss Hart Ames Wren'.split(' ');
export const WEEK_WITH_DATA = '2026-W51';
export const MONTH_END_WEEK = '2026-W53';
const COUNT = 55;

function row(n: number, date: string, late: boolean): SummaryRow {
  const base: SummaryRow = {
    course: 'CS 150',
    title: 'Midterm 1, CS 150',
    date,
    scheduledStart: '09:00',
    scheduledEnd: '11:00',
    checkedInAt: `${date} 08:55`,
    method: 'Check-in code',
    confirmedBy: null,
    status: 'present',
    statusLabel: 'Checked in',
    minutes: 120,
    canChangeNote: null,
    updatedNote: null,
  };
  if (n % 7 === 2) return { ...base, method: 'Confirmed by professor', confirmedBy: 'Professor' };
  if (n % 11 === 3)
    return {
      ...base,
      method: 'Walk-in, approved by department admin',
      confirmedBy: 'Department admin',
    };
  if (n % 13 === 4)
    return {
      ...base,
      status: 'missing',
      statusLabel: 'No check-in recorded',
      checkedInAt: null,
      method: null,
    };
  return late ? { ...base, checkedInAt: `${date} 09:07`, lateAt: '09:07' } : base;
}

function person(n: number, date: string): PersonSummary {
  const rows = [row(n, date, n === 5 || n === 6)];
  const mins = rows.reduce((a, r) => a + r.minutes, 0);
  const checked = rows.filter((r) => r.status === 'present').reduce((a, r) => a + r.minutes, 0);
  const sub = { shifts: rows.length, scheduledMinutes: mins, checkedInMinutes: checked };
  return {
    personId: `p-s${n}`,
    displayName: `${NAMES[n % NAMES.length] ?? 'Kit'} ${LAST[Math.floor(n / NAMES.length) % LAST.length] ?? 'Ames'} ${String(n).padStart(2, '0')}`,
    rows,
    part: sub,
    month: { ...sub, monthKey: date.slice(0, 7), monthClosed: false },
    totalsLabel: 'in {unit} only',
    totalHeadings: {
      part: 'Scheduled minutes, this part',
      partCheckedIn: 'Scheduled minutes of shifts with a check-in, this part',
      month: 'Scheduled minutes, {month} so far',
      monthCheckedIn: 'Scheduled minutes of shifts with a check-in, {month} so far',
    },
  };
}

/** `reports.weeklySummary`: an audited read of one unit; a week with no shifts has no rows. */
export function weekly(
  s: MockState,
  input: Input<'reports.weeklySummary'>,
  now: number,
  tz: string,
): WeeklySummary {
  const unitId = requireUnit(s, input.unitPath, 'reports.weeklySummary');
  const monday = mondayOfKey(input.weekKey);
  if (monday === undefined || !/^\d{4}-\d{2}$/.test(input.monthKey)) return fail('INVALID_INPUT');
  disclose(s, 'reports.weeklySummary', unitId);
  const start = input.monthKey === monday.slice(0, 7) ? monday : `${input.monthKey}-01`;
  const sunday = addDays(monday, 6);
  const end =
    sunday.slice(0, 7) === input.monthKey ? sunday : addDays(`${sunday.slice(0, 7)}-01`, -1);
  const has = input.weekKey === WEEK_WITH_DATA || input.weekKey === MONTH_END_WEEK;
  // Ready two days after the part ends, counted from local midnight after its last day in the org zone.
  const readyAt = Date.parse(endExclusive(end, tz)) + 2 * 24 * MS_HOUR;
  return {
    unitId,
    weekKey: input.weekKey,
    monthKey: input.monthKey,
    startDate: start,
    endDate: end,
    notice: s.admin.noticeText,
    generatedAt: new Date(now).toISOString(),
    generatedLabel: `Generated ${fmtDate(now, tz)}`,
    readyAt: new Date(readyAt).toISOString(),
    banner: now < readyAt ? `Not final. This summary is ready on ${fmtDate(readyAt, tz)}.` : null,
    people: has ? Array.from({ length: COUNT }, (_, i) => person(i, start)) : [],
  };
}

export function csv(
  s: MockState,
  input: Input<'reports.weeklySummaryCsv'>,
  now: number,
  tz: string,
) {
  refuseInTrial(s, 'reports.weeklySummaryCsv');
  const unitId = requireUnit(s, input.unitPath, 'reports.weeklySummaryCsv');
  disclose(s, 'reports.weeklySummaryCsv', unitId);
  if (input.acknowledged !== true) return fail('NOT_ACKNOWLEDGED');
  const week = weekly(s, input, now, tz);
  if (week.people.length === 0) return fail('INVALID_INPUT');
  s.admin.csvLog = s.admin.csvLog.filter((t) => now - t < MS_HOUR);
  if (s.admin.csvLog.length >= 20) return fail('RATE_LIMITED');
  s.admin.csvLog.push(now);
  record(s, 'csv', unitId);
  return {
    url: `https://files.example.invalid/${input.weekKey}-${input.monthKey}.csv`,
    fileName: `proctoring-summary-${input.weekKey}-${input.monthKey}.csv`,
    expiresAt: new Date(now + 15 * 60_000).toISOString(),
  };
}

const UNIT_NAMES: readonly [string, string][] = [
  ['u1', 'Computer Science'],
  ['u2', 'Mathematics'],
  ['u3', 'Statistics'],
];

/** `reports.hours` with an org path: totals per department, never a person (R13-4). */
export function unitTotals(s: MockState, input: Input<'reports.hours'>, now: number) {
  requireRole(s, 'org_admin', 'reports.hours');
  if (!/^orgs\/[\w-]+$/.test(input.orgPath)) return fail('INVALID_INPUT');
  const inRange = Date.parse(input.from) <= now && now <= Date.parse(input.to) + 62 * 24 * MS_HOUR;
  const rows: UnitTotal[] = inRange
    ? UNIT_NAMES.map(([unitId, name], i) => ({
        unitId,
        name,
        // The last department has two ISAs, so the screen's "Fewer than 3" is exercised (R-UX-100).
        workers: i === UNIT_NAMES.length - 1 ? 2 : 12 - i * 3,
        events: 8 - i * 2,
        slots: 20 - i * 5,
        scheduledMinutes: 3600 - i * 900,
      }))
    : [];
  record(s, 'reports.hours', 'org');
  return { notice: s.admin.noticeText, rows, next: null };
}

export { weekKeyOf };
