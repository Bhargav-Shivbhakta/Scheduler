import fc from 'fast-check';
import { expect, it } from 'vitest';
import { checkEligibility } from './eligibility';
import { API_CODE_FOR_REASON } from './reasons';
import type { EligibilityReason } from './eligibility';
import { DEFAULT_ORG_POLICY, DEFAULT_UNIT_POLICY } from './policy';
import { assignment, baseInput, emptyBooking, reason, slotWith, START } from './testing.fixtures';
import { MS_PER_DAY, MS_PER_HOUR, MS_PER_MINUTE } from './types';
import { weekKeyFor } from './weeks';
import { addDays, zonedToUtc } from './zone';

const LA = 'America/Los_Angeles';
const SLOT_END = START + 50 * MS_PER_MINUTE;
const once = (startsAt: number, endsAt: number) => ({ kind: 'once' as const, startsAt, endsAt });
const busyOnly = (...busy: ReturnType<typeof once>[]) => ({ ...emptyBooking, busy });

it('[R-CLM-025] a class ending exactly at the slot start conflicts when the buffer is above 0', () => {
  const booking = busyOnly(once(START - 60 * MS_PER_MINUTE, START));
  expect(reason(baseInput({ booking }))).toBe('TIME_CONFLICT');
  const noBuffer = { ...DEFAULT_UNIT_POLICY, bufferMinutes: 0 };
  expect(reason(baseInput({ booking, unitPolicy: noBuffer }))).toBe('OK');
});

it('[R-CLM-025] the buffer applies after the slot too, and only up to the buffer', () => {
  const after = (gapMinutes: number) =>
    busyOnly(once(SLOT_END + gapMinutes * MS_PER_MINUTE, SLOT_END + 120 * MS_PER_MINUTE));
  expect(reason(baseInput({ booking: after(14) }))).toBe('TIME_CONFLICT');
  expect(reason(baseInput({ booking: after(15) }))).toBe('OK');
  const before = busyOnly(once(START - 120 * MS_PER_MINUTE, START - 15 * MS_PER_MINUTE));
  expect(reason(baseInput({ booking: before }))).toBe('OK');
});

it('[R-CLM-025] a weekly class ending at the slot start also conflicts through the buffer', () => {
  const weekly = { kind: 'weekly' as const, isoWeekday: 3, startMinute: 480, endMinute: 600 };
  expect(reason(baseInput({ booking: { ...emptyBooking, busy: [weekly] } }))).toBe('TIME_CONFLICT');
});

it('[R-CLM-003] an event of 24 hours or more checks every local date it covers', () => {
  const start = START;
  const end = START + 30 * MS_PER_HOUR; // Thu 16:00 PST
  const slot = slotWith({ startsAt: start, endsAt: end });
  const event = { ...baseInput().event, endsAt: end };
  const thursday = { kind: 'weekly' as const, isoWeekday: 4, startMinute: 780, endMinute: 840 };
  const friday = { ...thursday, isoWeekday: 5 };
  const run = (b: typeof thursday) =>
    reason(baseInput({ slot, event, booking: { ...emptyBooking, busy: [b] } }));
  expect(run(thursday)).toBe('TIME_CONFLICT');
  expect(run(friday)).toBe('OK');
  const long = slotWith({ startsAt: start, endsAt: start + 3 * MS_PER_DAY });
  const lateBlock = { ...thursday, isoWeekday: 5 };
  const longEvent = { ...event, endsAt: long.endsAt };
  expect(
    reason(
      baseInput({ slot: long, event: longEvent, booking: { ...emptyBooking, busy: [lateBlock] } }),
    ),
  ).toBe('TIME_CONFLICT');
});

const SUNDAY = Date.UTC(2027, 2, 7, 20); // Sun 12:00 PST
it('[R-HRS-039] a Sunday-start workweek puts Sunday with the following Monday', () => {
  const sun = (i: number) => weekKeyFor(SUNDAY + i * MS_PER_DAY, LA, 7);
  expect([0, 1, 2, 3, 4, 5, 6].map(sun)).toEqual(Array(7).fill(sun(0)));
  expect(sun(7)).not.toBe(sun(0));
  expect(weekKeyFor(SUNDAY - MS_PER_DAY, LA, 7)).not.toBe(sun(0));
  expect(weekKeyFor(SUNDAY, LA, 1)).toBe(weekKeyFor(SUNDAY - MS_PER_DAY, LA, 1));
  expect(() => weekKeyFor(SUNDAY, LA, 0)).toThrow();
  expect(() => weekKeyFor(SUNDAY, LA, 8)).toThrow();
});

it('[R-HRS-039] a non-Monday week start stays whole across spring-forward and fall-back', () => {
  // Sunday-start week of 2027-03-14 (clocks jump 02:00 to 03:00).
  const at = (h: number, m: number) => weekKeyFor(Date.UTC(2027, 2, 14, h, m), LA, 7);
  expect(at(9, 59)).toBe(at(10, 1)); // 01:59 PST and 03:01 PDT
  expect(at(10, 1)).toBe(weekKeyFor(Date.UTC(2027, 2, 20, 6, 59), LA, 7)); // Sat 23:59 PDT
  expect(at(9, 59)).not.toBe(weekKeyFor(Date.UTC(2027, 2, 14, 7, 59), LA, 7)); // Sat 23:59 PST
  // Wednesday-start week containing fall-back on Sun 2027-11-07.
  const wed = (t: number) => weekKeyFor(t, LA, 3);
  expect(wed(Date.UTC(2027, 10, 3, 20))).toBe(wed(Date.UTC(2027, 10, 7, 8, 30))); // Wed to 01:30 PDT
  expect(wed(Date.UTC(2027, 10, 7, 9, 30))).toBe(wed(Date.UTC(2027, 10, 9, 7, 59))); // 01:30 PST to Tue 23:59
  expect(wed(Date.UTC(2027, 10, 10, 9))).not.toBe(wed(Date.UTC(2027, 10, 9, 7, 59)));
});

it('[R-HRS-039] property: seven days from any start day share a key; the day before differs', () => {
  fc.assert(
    fc.property(
      fc.integer({ min: 1, max: 7 }),
      fc.integer({ min: 0, max: 600 }),
      (startDay, offset) => {
        const base = Date.UTC(2026, 0, 5, 20) + offset * MS_PER_DAY;
        const dow = new Date(base).getUTCDay() || 7;
        const first = base - ((dow - startDay + 7) % 7) * MS_PER_DAY;
        const keys = [0, 1, 2, 3, 4, 5, 6].map((i) =>
          weekKeyFor(first + i * MS_PER_DAY, LA, startDay),
        );
        expect(new Set(keys).size).toBe(1);
        expect(weekKeyFor(first - MS_PER_DAY, LA, startDay)).not.toBe(keys[0]);
        expect(weekKeyFor(first + 7 * MS_PER_DAY, LA, startDay)).not.toBe(keys[0]);
      },
    ),
  );
});

it('[R-CLM-006, R-HRS-039] the weekly cap counts the org workweek, not the ISO week', () => {
  // Slot Wed 2027-03-10; claims on Sun 7, Mon 8, Tue 9 are one workweek only for a Sunday start.
  const held = [7, 8, 9].map((d) => assignment(Date.UTC(2027, 2, d, 18), 60, `s${d}`));
  const booking = { ...emptyBooking, assignments: held };
  const sunday = { ...DEFAULT_ORG_POLICY, workweekStartDay: 7 };
  expect(reason(baseInput({ booking }))).toBe('OK');
  expect(reason(baseInput({ booking, orgPolicy: sunday }))).toBe('WEEKLY_CAP');
});

it('[R-CLM-003] the spring-forward gap maps 02:30 to 01:30 (the earlier wall time)', () => {
  expect(zonedToUtc('2027-03-14', 150, LA)).toBe(Date.UTC(2027, 2, 14, 9, 30));
  expect(zonedToUtc('2027-03-14', 90, LA)).toBe(Date.UTC(2027, 2, 14, 9, 30));
  expect(zonedToUtc('2027-03-14', 180, LA)).toBe(Date.UTC(2027, 2, 14, 10, 0));
  expect(addDays('2027-02-28', 1)).toBe('2027-03-01');
});

it('[R-CLM-002] reason codes map to API errors exactly as decision T-17 (amended)', () => {
  const notEligible = (reason: EligibilityReason) => ({ code: 'NOT_ELIGIBLE', reason });
  const expected: Record<EligibilityReason, unknown> = {
    SLOT_NOT_OPEN: { code: 'SLOT_TAKEN' },
    EVENT_NOT_LOCKED: { code: 'EVENT_NOT_LOCKED' },
    NOT_MEMBER: notEligible('NOT_MEMBER'),
    EVENT_STARTED: { code: 'EVENT_STARTED' },
    EVENT_CHANGING: { code: 'EVENT_CHANGING' },
    TIME_CONFLICT: notEligible('TIME_CONFLICT'),
    WEEKLY_CAP: notEligible('WEEKLY_CAP'),
    DAILY_CAP: notEligible('DAILY_CAP'),
    HOUR_CAP_HARD: { code: 'HOUR_CAP_HARD' },
    SURVEY_PENDING: notEligible('SURVEY_PENDING'),
    HOLD_BY_OTHER: notEligible('HOLD_BY_OTHER'),
    ENROLLED_IN_OFFERING: notEligible('ENROLLED_IN_OFFERING'),
    ACCESS_NOT_STARTED: notEligible('ACCESS_NOT_STARTED'),
    ACCESS_ENDS: notEligible('ACCESS_ENDS'),
  };
  expect(API_CODE_FOR_REASON).toEqual(expected);
  const r = checkEligibility(baseInput({ isActiveMember: false }));
  expect(!r.ok && API_CODE_FOR_REASON[r.reason]).toEqual({
    code: 'NOT_ELIGIBLE',
    reason: 'NOT_MEMBER',
  });
});

const gapBooking = (gapMinutes: number, extra = {}) => ({
  ...emptyBooking,
  assignments: [
    { ...assignment(START - 110 * MS_PER_MINUTE - gapMinutes * MS_PER_MINUTE, 110), ...extra },
  ],
});
const noDaily = { ...DEFAULT_UNIT_POLICY, dailyShiftCap: 5 };

it('[R-CLM-025, R-CLM-022] back-to-back assignments conflict while the gap is under 2 x buffer', () => {
  for (const gap of [0, 1, 29]) {
    expect(reason(baseInput({ booking: gapBooking(gap), unitPolicy: noDaily })), `gap ${gap}`).toBe(
      'TIME_CONFLICT',
    );
  }
});

it('[R-CLM-025, R-CLM-022] a gap of exactly 2 x buffer does not conflict; the other side is symmetric', () => {
  expect(reason(baseInput({ booking: gapBooking(30), unitPolicy: noDaily }))).toBe('OK');
  const after = { ...emptyBooking, assignments: [assignment(SLOT_END + 29 * MS_PER_MINUTE, 60)] };
  const apart = { ...emptyBooking, assignments: [assignment(SLOT_END + 30 * MS_PER_MINUTE, 60)] };
  expect(reason(baseInput({ booking: after, unitPolicy: noDaily }))).toBe('TIME_CONFLICT');
  expect(reason(baseInput({ booking: apart, unitPolicy: noDaily }))).toBe('OK');
  const zero = { ...noDaily, bufferMinutes: 0 };
  expect(reason(baseInput({ booking: gapBooking(0), unitPolicy: zero }))).toBe('OK');
});

it('[R-CLM-025] an assignment uses its own unit buffer when it carries one', () => {
  const bigger = gapBooking(30, { bufferMinutes: 30 });
  expect(reason(baseInput({ booking: bigger, unitPolicy: noDaily }))).toBe('TIME_CONFLICT');
  const smaller = gapBooking(15, { bufferMinutes: 0 });
  expect(reason(baseInput({ booking: smaller, unitPolicy: noDaily }))).toBe('OK');
  expect(() =>
    checkEligibility(baseInput({ booking: gapBooking(30, { bufferMinutes: -1 }) })),
  ).toThrow();
});

it('[R-HRS-037] the hour ceiling defaults to 1200 and a low ceiling refuses every claim', () => {
  const high = { softWeeklyMinutes: 1500, hardWorkWeeklyMinutes: 1500, workweekStartDay: 1 };
  expect(() => checkEligibility(baseInput({ orgPolicy: high }))).toThrow();
  expect(checkEligibility(baseInput({ orgPolicy: high, hourCeilingMinutes: 1500 }))).toMatchObject({
    ok: true,
  });
  for (const ceiling of [600, 0, -5, Number.NaN, 1199.5]) {
    expect(
      () => checkEligibility(baseInput({ hourCeilingMinutes: ceiling })),
      String(ceiling),
    ).toThrow();
  }
});
