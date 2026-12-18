import { expect, it } from 'vitest';
import { buildPeople } from './summary';
import { COPY, TZ, fact } from './testing.fakes';
import type { PeriodPart, ShiftFact } from './types';

const START = Date.UTC(2027, 2, 10, 18, 0);
const PART: PeriodPart = {
  weekKey: '2027-W10',
  monthKey: '2027-03',
  startsAt: new Date(START - 86_400_000).toISOString(),
  endsAt: new Date(START + 6 * 86_400_000).toISOString(),
  startDate: '2027-03-09',
  endDate: '2027-03-15',
  closesMonth: false,
};
const build = (facts: ShiftFact[]) => {
  const names = new Map([['pw1', 'Ada']]);
  const input = { facts, part: PART, timeZone: TZ, copy: COPY, unitName: 'CS', names };
  return buildPeople({ ...input, readyAtMs: START, withContest: false })[0];
};
const shift = (n: number, over: Partial<ShiftFact>): ShiftFact =>
  fact({
    personId: 'pw1',
    creditMinutes: 60,
    slotPath: `s${n}`,
    startsAt: START + n * 3_600_000,
    ...over,
  });

it('[R-CHK-044] a no-show row shows 0 minutes and no subtotal counts it', () => {
  const p = build([shift(1, { status: 'present' }), shift(2, { status: 'missing' })]);
  expect(p?.rows.map((r) => r.minutes)).toEqual([60, 0]);
  expect(p?.part.scheduledMinutes).toBe(60);
  expect(p?.month.scheduledMinutes).toBe(60);
  expect(p?.part.shifts).toBe(2);
});

it('[R-CHK-044] a corrected no-show brings its minutes back with an Updated note', () => {
  const back = shift(2, { status: 'corrected', confirmedByRole: 'admin', changedAt: START + 1e8 });
  const p = build([shift(1, { status: 'present' }), back]);
  expect(p?.rows[1]?.minutes).toBe(60);
  expect(p?.rows[1]?.updatedNote).toMatch(/^Updated /);
  expect(p?.part.scheduledMinutes).toBe(120);
});

it('[R-CHK-044] not run and a waiting walk-in keep their minutes; a covered shift has none', () => {
  const p = build([
    shift(1, { status: 'not_run' }),
    shift(2, { status: 'substitute_pending' }),
    shift(3, { status: 'substituted' }),
  ]);
  expect(p?.rows.map((r) => [r.statusLabel, r.minutes])).toEqual([
    ['Not run', 60],
    ['Walk-in waiting', 60],
    ['Covered by another', 0],
  ]);
  expect(p?.part.scheduledMinutes).toBe(120);
  expect(p?.part.checkedInMinutes).toBe(0);
});

it('[R-CHK-044] a walk-in row shows the walk-in method and its minutes', () => {
  const p = build([shift(1, { status: 'present', method: 'walk_in', confirmedByRole: 'admin' })]);
  expect(p?.rows[0]).toMatchObject({ method: 'Walk-in', minutes: 60 });
  expect(p?.part.checkedInMinutes).toBe(60);
});

it('[R-CHK-045] the after-start line shows only where the caller asks for it, with the clock time', () => {
  const late = shift(1, { status: 'present', lateAt: START + 4 * 60_000 });
  const names = new Map([['pw1', 'Ada']]);
  const input = { facts: [late], part: PART, timeZone: TZ, copy: COPY, unitName: 'CS', names };
  const on = buildPeople({ ...input, readyAtMs: START, withContest: false, withLate: true });
  const off = buildPeople({ ...input, readyAtMs: START, withContest: false });
  expect(on[0]?.rows[0]?.afterStart).toBe('Checked in at 10:04, after the event started');
  expect(off[0]?.rows[0]).not.toHaveProperty('afterStart');
  expect(JSON.stringify(off)).not.toMatch(/after the event started/);
});

it('[R-CHK-045] a fact with no lateness never shows the line, even when asked', () => {
  const names = new Map([['pw1', 'Ada']]);
  const input = { facts: [shift(1, { status: 'present' })], part: PART, timeZone: TZ, copy: COPY };
  const p = buildPeople({
    ...input,
    unitName: 'CS',
    names,
    readyAtMs: START,
    withContest: false,
    withLate: true,
  });
  expect(p[0]?.rows[0]).not.toHaveProperty('afterStart');
});

it('[R-CHK-044] a no-show under contest stays at 0 minutes until the correction is decided', () => {
  const p = build([shift(1, { status: 'present' }), shift(2, { status: 'contested' })]);
  expect(p?.rows.map((r) => r.minutes)).toEqual([60, 0]);
  expect(p?.part.scheduledMinutes).toBe(60);
});

it('[R-CHK-039] a walk-in not approved shows its label, 0 minutes and the HR timesheet line, and counts nowhere', () => {
  const p = build([shift(1, { status: 'present' }), shift(2, { status: 'walk_in_not_approved' })]);
  expect(p?.rows[1]).toMatchObject({
    statusLabel: 'Walk-in not approved',
    minutes: 0,
    hrNote: 'Not a timesheet: use your HR timesheet.',
  });
  expect(p?.rows[0]).not.toHaveProperty('hrNote');
  expect(p?.part.scheduledMinutes).toBe(60);
});
