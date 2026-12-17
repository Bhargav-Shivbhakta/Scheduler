import { must } from './testing.must';
import { expect, it } from 'vitest';
import { addDays, isoWeekday, weekKeyFor, zonedToUtc } from '../rules';
import {
  approverDeadlineAt,
  partReadyAt,
  periodPart,
  requireReadyBeforeApprover,
  summaryPeriods,
  weekStartDate,
} from './periods';
import { codeOf } from './testing.fakes';

const POLICY = { timeZone: 'America/Los_Angeles', workweekStartDay: 1 };
const lastDayOf = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
const range = (from: string, to: string, tz = POLICY.timeZone) => ({
  fromMs: zonedToUtc(from, 0, tz),
  toMs: zonedToUtc(to, 0, tz),
});

it('[R-RPT-001] splits the week at a month end that falls on every weekday', () => {
  const seen = new Set<number>();
  for (let y = 2026; y <= 2028; y += 1) {
    for (let m = 1; m <= 12; m += 1) {
      const last = lastDayOf(y, m);
      const weekday = isoWeekday(last);
      if (seen.has(weekday)) continue;
      seen.add(weekday);
      const parts = summaryPeriods(
        POLICY,
        range(addDays(last, -weekday + 1), addDays(last, 7 - weekday + 1)),
      );
      const week = parts.filter((p) => p.weekKey === parts[0]?.weekKey);
      if (weekday === 7) {
        expect(week).toHaveLength(1);
        expect(week[0]?.closesMonth).toBe(true);
      } else {
        expect(week).toHaveLength(2);
        expect(week[0]?.endDate).toBe(last);
        expect(week[0]?.closesMonth).toBe(true);
        expect(week[1]?.startDate).toBe(addDays(last, 1));
        expect(week[1]?.monthKey).toBe(addDays(last, 1).slice(0, 7));
      }
    }
  }
  expect([...seen].sort()).toEqual([1, 2, 3, 4, 5, 6, 7]);
});

it('[R-RPT-001] April ending on a Wednesday: Mon-Wed closes April, Thu-Sun opens May', () => {
  const [a, b] = summaryPeriods(POLICY, range('2024-04-29', '2024-05-06'));
  expect([a?.monthKey, a?.startDate, a?.endDate]).toEqual([
    '2024-04',
    '2024-04-29',
    '2024-05-01'.replace('05-01', '04-30'),
  ]);
  expect(isoWeekday('2024-04-30')).toBe(2);
  expect(b?.startDate).toBe('2024-05-01');
  expect(b?.endDate).toBe('2024-05-05');
  expect(a?.weekKey).toBe(b?.weekKey);
});

it('[R-RPT-001] gives UTC boundaries in the organization zone across daylight-saving changes', () => {
  const spring = summaryPeriods(POLICY, range('2027-03-08', '2027-03-22'));
  expect(spring.map((p) => p.startsAt)).toEqual([
    '2027-03-08T08:00:00.000Z',
    '2027-03-15T07:00:00.000Z',
  ]);
  const fall = summaryPeriods(POLICY, range('2027-11-01', '2027-11-15'));
  expect(fall.map((p) => p.startsAt)).toEqual([
    '2027-11-01T07:00:00.000Z',
    '2027-11-08T08:00:00.000Z',
  ]);
  expect(Date.parse(must(fall[0]).endsAt)).toBe(Date.parse(must(fall[1]).startsAt));
});

it('[R-RPT-001] splits the week that holds the year end, keeping one week key', () => {
  const parts = summaryPeriods(POLICY, range('2026-12-28', '2027-01-04'));
  expect(parts.map((p) => [p.weekKey, p.monthKey, p.startDate, p.endDate])).toEqual([
    ['2026-W53', '2026-12', '2026-12-28', '2026-12-31'],
    ['2026-W53', '2027-01', '2027-01-01', '2027-01-03'],
  ]);
});

it('[R-RPT-001] follows workweekStartDay 7 (Sunday) and never a fixed day', () => {
  const parts = summaryPeriods(
    { ...POLICY, workweekStartDay: 7 },
    range('2027-01-03', '2027-01-17'),
  );
  expect(parts.map((p) => p.startDate)).toEqual(['2027-01-03', '2027-01-10']);
  for (const day of [1, 2, 3, 4, 5, 6, 7]) {
    const start = must(
      summaryPeriods({ ...POLICY, workweekStartDay: day }, range('2027-02-10', '2027-02-11'))[0],
    );
    expect(isoWeekday(start.startDate)).toBe(day);
  }
});

it('[R-RPT-001] a part by its keys is the part the range gives, for every start day', () => {
  for (const day of [1, 3, 7]) {
    const policy = { ...POLICY, workweekStartDay: day };
    for (const p of summaryPeriods(policy, range('2026-12-01', '2027-03-15'))) {
      expect(periodPart(policy, p.weekKey, p.monthKey)).toEqual(p);
      expect(weekKeyFor(Date.parse(p.startsAt), policy.timeZone, day)).toBe(p.weekKey);
    }
  }
  expect(weekStartDate('2027-W01', 1)).toBe('2027-01-04');
});

it('[R-RPT-001] refuses bad ranges, bad start days and weeks or months that do not exist', async () => {
  const r = range('2027-01-01', '2027-01-08');
  expect(
    await codeOf(
      Promise.resolve().then(() => summaryPeriods({ ...POLICY, workweekStartDay: 0 }, r)),
    ),
  ).toBe('INVALID_INPUT');
  expect(
    await codeOf(Promise.resolve().then(() => summaryPeriods(POLICY, { fromMs: 5, toMs: 5 }))),
  ).toBe('INVALID_INPUT');
  expect(
    await codeOf(
      Promise.resolve().then(() => summaryPeriods(POLICY, { fromMs: 0, toMs: 2000 * 86_400_000 })),
    ),
  ).toBe('INVALID_INPUT');
  expect(
    await codeOf(Promise.resolve().then(() => periodPart(POLICY, '2027-W53', '2027-01'))),
  ).toBe('INVALID_INPUT');
  expect(
    await codeOf(Promise.resolve().then(() => periodPart(POLICY, '2027-W02', '2027-13'))),
  ).toBe('INVALID_INPUT');
  expect(
    await codeOf(Promise.resolve().then(() => periodPart(POLICY, '2027-W02', '2027-02'))),
  ).toBe('INVALID_INPUT');
  expect(periodPart(POLICY, '2026-W53', '2027-01').startDate).toBe('2027-01-01');
});

const policy = {
  ...POLICY,
  payPeriod: 'calendar_month' as const,
  timesheetDeadlineDay: 1,
  approverDeadlineDay: 5,
  monthEndReminder: false,
};

const monthEnds = (): [number, number][] => [
  [2027, 2],
  [2028, 2],
  [2027, 4],
  [2027, 1],
  [2027, 12],
];

it('[R-RPT-015] a month-end part is ready 24 hours after it closes, the start of the 2nd', () => {
  for (const [y, m] of monthEnds()) {
    const last = lastDayOf(y, m);
    const part = must(
      summaryPeriods(policy, range(last, addDays(last, 1))).find((p) => p.closesMonth),
    );
    expect(partReadyAt(part)).toBe(Date.parse(part.endsAt) + 24 * 3_600_000);
    expect(partReadyAt(part)).toBe(zonedToUtc(addDays(last, 2), 0, policy.timeZone));
  }
});

it('[R-RPT-017] a month-end part is ready before the approver deadline, in months of 28 to 31 days', () => {
  for (const [y, m] of monthEnds()) {
    const last = lastDayOf(y, m);
    const part = must(
      summaryPeriods(policy, range(last, addDays(last, 1))).find((p) => p.closesMonth),
    );
    const deadline = must(approverDeadlineAt(part, policy));
    expect(partReadyAt(part)).toBeLessThan(deadline);
    expect(deadline).toBe(zonedToUtc(addDays(last, 5), 1440, policy.timeZone));
    for (const day of [2, 3, 28])
      expect(partReadyAt(part)).toBeLessThan(
        must(approverDeadlineAt(part, { ...policy, approverDeadlineDay: day })),
      );
  }
  const mid = must(summaryPeriods(policy, range('2027-03-01', '2027-03-08'))[0]);
  expect(approverDeadlineAt(mid, policy)).toBeNull();
});

it('[R-RPT-015] a part that does not end a month is ready 24 hours after it closes', () => {
  const part = must(summaryPeriods(policy, range('2027-03-01', '2027-03-08'))[0]);
  expect(part.closesMonth).toBe(false);
  expect(partReadyAt(part)).toBe(Date.parse(part.endsAt) + 86_400_000);
});

it('[R-RPT-017] a month-end part that would be ready after the approver deadline is refused', async () => {
  const part = must(
    summaryPeriods(policy, range('2027-04-30', '2027-05-01')).find((p) => p.closesMonth),
  );
  requireReadyBeforeApprover(part, policy);
  const late = { ...policy, approverDeadlineDay: 1 };
  expect(await codeOf(Promise.resolve().then(() => requireReadyBeforeApprover(part, late)))).toBe(
    'INVALID_INPUT',
  );
  const mid = must(summaryPeriods(policy, range('2027-03-01', '2027-03-08'))[0]);
  requireReadyBeforeApprover(mid, late);
});
