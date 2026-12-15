import { expect, it } from 'vitest';
import { checkDrop } from './drop';
import { checkHold } from './hold';
import { decideOverCap } from './overcap';
import { DEFAULT_ORG_POLICY, DEFAULT_UNIT_POLICY } from './policy';
import { DAY, FakeWorker, slotOf, lockEvent, postEvent } from './testing.fakes';
import { MS_PER_HOUR } from './types';

/** Mon 2027-03-08 10:00 PST starts the week used below. */
const MON = Date.UTC(2027, 2, 8, 18, 0);
const NOW = MON - 10 * DAY;
const open = (id: string, day: number, over: Partial<Parameters<typeof postEvent>[0]> = {}) =>
  lockEvent(
    postEvent({
      id,
      startsAt: MON + day * DAY,
      lengthMinutes: 50,
      headcount: 20,
      now: NOW,
      ...over,
    }),
  );

it('[R-CLM-006, R-CLM-009, R-CLM-010] a 4th claim in one local week is refused, whichever unit each claim is in', () => {
  const w = new FakeWorker('w1');
  const days = [0, 1, 2, 3];
  const events = days.map((d) => open(`e${d}`, d));
  const results = events.map((e) => w.claim(e, slotOf(e), MON - DAY));
  expect(results.map((r) => (r.ok ? 'ok' : r.reason))).toEqual(['ok', 'ok', 'ok', 'WEEKLY_CAP']);
  const nextWeek = open('n', 7);
  expect(w.claim(nextWeek, slotOf(nextWeek), MON - DAY)).toMatchObject({ ok: true });
});

it('[R-CLM-007] a second shift on the same day is refused, the next day is fine', () => {
  const w = new FakeWorker('w1');
  const morning = open('m', 0);
  const evening = open('v', 0, { startsAt: MON + 8 * MS_PER_HOUR });
  expect(w.claim(morning, slotOf(morning), MON - DAY)).toMatchObject({ ok: true });
  expect(w.claim(evening, slotOf(evening), MON - DAY)).toMatchObject({ reason: 'DAILY_CAP' });
  const next = open('x', 1);
  expect(w.claim(next, slotOf(next), MON - DAY)).toMatchObject({ ok: true });
});

it('[R-CLM-011, R-SRV-007] a pending survey blocks claims but not a held slot already assigned', () => {
  const w = new FakeWorker('w1');
  const e = open('s', 0);
  expect(w.claim(e, slotOf(e), MON - DAY)).toMatchObject({ ok: true });
  w.booking = { ...w.booking, pendingSurveyCount: 1 };
  const other = open('o', 2);
  expect(w.claim(other, slotOf(other), MON - DAY)).toEqual({
    ok: false,
    reason: 'SURVEY_PENDING',
  });
  expect(w.booking.assignments).toHaveLength(1);
});

it('[R-HRS-019, R-HRS-034] hours: exact limit assigns, one step over becomes a request, hard cap refuses', () => {
  const credit = slotOf(open('c', 0)).creditMinutes;
  const exact = new FakeWorker('w1', DEFAULT_ORG_POLICY.softWeeklyMinutes - credit);
  const e = open('h', 0);
  expect(exact.claim(e, slotOf(e), MON - DAY)).toEqual({ ok: true, needsOverCapRequest: false });
  const over = new FakeWorker('w2', DEFAULT_ORG_POLICY.softWeeklyMinutes - credit + 30);
  expect(over.claim(e, slotOf(e), MON - DAY)).toEqual({ ok: true, needsOverCapRequest: true });
  expect(over.booking.assignments).toHaveLength(0);
});

it('[R-HRS-034] work alone past the hard limit is refused even in approval mode', () => {
  const w = new FakeWorker('w1', 0);
  [0, 1].forEach((d) => {
    const e = open(`k${d}`, d, { lengthMinutes: 400 });
    expect(w.claim(e, slotOf(e), MON - DAY)).toMatchObject({ ok: true });
  });
  expect(w.workMinutesInWeekOf(MON)).toBe(900);
  const more = open('z', 2, { lengthMinutes: 300 });
  expect(w.claim(more, slotOf(more), MON - DAY, 'approval')).toEqual({
    ok: false,
    reason: 'HOUR_CAP_HARD',
  });
});

it('[R-HRS-019] an approved over-cap request lowers grading so the week stays within the limit', () => {
  const e = open('a', 0);
  const w = new FakeWorker('w1', 1180);
  expect(w.claim(e, slotOf(e), MON - DAY)).toMatchObject({ needsOverCapRequest: true });
  const slot = slotOf(e);
  const decision = decideOverCap({
    allocatedMinutes: w.allocatedMinutes,
    workMinutes: w.workMinutesInWeekOf(MON),
    slotMinutes: slot.creditMinutes,
    softWeeklyMinutes: DEFAULT_ORG_POLICY.softWeeklyMinutes,
    hardWorkWeeklyMinutes: DEFAULT_ORG_POLICY.hardWorkWeeklyMinutes,
    requestExpiresAt: MON - DAY,
    now: MON - 2 * DAY,
  });
  expect(decision).toEqual({
    ok: true,
    newAllocatedMinutes: 1200 - slot.creditMinutes,
    reducedByMinutes: 1180 - 1200 + slot.creditMinutes,
  });
  w.allocatedMinutes = decision.ok ? decision.newAllocatedMinutes : -1;
  expect(w.claim(e, slot, MON - DAY, 'approval')).toEqual({ ok: true, needsOverCapRequest: false });
});

it('[R-DRP-001, R-DRP-002, R-DRP-005, R-DRP-006] drops: allowed before start, late inside 24 h', () => {
  const e = open('d', 0);
  const base = { workerId: 'w1', assigneeId: 'w1', event: e.view, unitPolicy: DEFAULT_UNIT_POLICY };
  const at = (now: number) => checkDrop({ ...base, now });
  expect(at(MON - 25 * MS_PER_HOUR)).toEqual({ ok: true, late: false });
  expect(at(MON - 24 * MS_PER_HOUR)).toEqual({ ok: true, late: false });
  expect(at(MON - 24 * MS_PER_HOUR + 1)).toEqual({ ok: true, late: true });
  expect(at(MON)).toMatchObject({ ok: false, reason: 'EVENT_STARTED' });
});

it('[R-SRV-012, R-SRV-013, R-SRV-014, R-SRV-017] survey holds: window, one at a time, 3 a day, 2 minutes', () => {
  const now = MON - 48 * MS_PER_HOUR;
  const base = {
    slotPath: 's/1',
    eventStartsAt: MON,
    pendingSurveyCount: 1,
    surveysEnabled: true,
    eligibility: { ok: true as const, needsOverCapRequest: false },
    activeHold: null,
    holdsToday: 0,
    holdsDayKey: '2027-03-06',
    timeZone: 'America/Los_Angeles',
    now,
  };
  const first = checkHold(base);
  expect(first).toEqual({ ok: true, holdUntil: now + 120_000, existing: false });
  const activeHold = { slotPath: 's/1', until: now + 120_000 };
  expect(checkHold({ ...base, activeHold, now: now + 1000 })).toEqual({
    ok: true,
    holdUntil: now + 120_000,
    existing: true,
  });
  expect(checkHold({ ...base, activeHold: { ...activeHold, slotPath: 's/2' } })).toMatchObject({
    reason: 'ALREADY_HOLDING',
  });
  expect(checkHold({ ...base, holdsToday: 3 })).toMatchObject({ reason: 'DAILY_LIMIT' });
  expect(checkHold({ ...base, eventStartsAt: MON + 40 * DAY })).toMatchObject({
    reason: 'OUTSIDE_WINDOW',
  });
});

it('[R-HRS-037, R-HRS-038, R-HRS-040] over-cap approval uses bounded limits and refuses after expiry', () => {
  const base = {
    allocatedMinutes: 1100,
    workMinutes: 0,
    slotMinutes: 90,
    softWeeklyMinutes: 1200,
    hardWorkWeeklyMinutes: 1200,
    requestExpiresAt: MON - DAY,
    now: MON - 2 * DAY,
  };
  expect(decideOverCap(base)).toMatchObject({ ok: true, newAllocatedMinutes: 1100 });
  expect(() =>
    decideOverCap({ ...base, softWeeklyMinutes: 2400, hardWorkWeeklyMinutes: 2400 }),
  ).toThrow();
  expect(() => decideOverCap({ ...base, hardWorkWeeklyMinutes: 1300 })).toThrow();
  expect(decideOverCap({ ...base, now: MON - DAY })).toEqual({
    ok: false,
    reason: 'REQUEST_EXPIRED',
  });
});

it('[R-CLM-025] a claim within 2 x buffer of an assignment conflicts', () => {
  const w = new FakeWorker('w1');
  const first = open('b1', 0);
  expect(w.claim(first, slotOf(first), MON - DAY)).toMatchObject({ ok: true });
  const adjacent = open('b2', 0, { startsAt: MON + 60 * 60_000 });
  expect(w.claim(adjacent, slotOf(adjacent), MON - DAY)).toMatchObject({ reason: 'TIME_CONFLICT' });
});

it('[R-HRS-039] the weekly cap follows the org workweek start day', () => {
  const run = (startDay: number) => {
    const w = new FakeWorker('w1');
    w.workweekStartDay = startDay;
    return [-1, 0, 1, 2].map((d) => {
      const e = open(`k${d}`, d);
      const r = w.claim(e, slotOf(e), MON - 2 * DAY);
      return r.ok ? 'ok' : r.reason;
    });
  };
  expect(run(1)).toEqual(['ok', 'ok', 'ok', 'ok']);
  expect(run(7)).toEqual(['ok', 'ok', 'ok', 'WEEKLY_CAP']);
});

it('[R-CLM-027] a claim without a time zone is rejected, never defaulted', () => {
  const w = new FakeWorker('w1');
  const e = open('z', 0);
  expect(() => w.claim(e, slotOf(e), MON - DAY, undefined, '')).toThrow();
});
