import { describe, expect, it } from 'vitest';
import { DEFAULT_UNIT_POLICY } from './policy';
import {
  assignment,
  baseInput,
  emptyBooking,
  MS_PER_DAY,
  MS_PER_MINUTE,
  reason,
  slotWith,
  START,
} from './testing.fixtures';

const end = START + 50 * MS_PER_MINUTE;
const weekly = (isoWeekday: number, startMinute: number, endMinute: number, extra = {}) => ({
  kind: 'weekly' as const,
  isoWeekday,
  startMinute,
  endMinute,
  ...extra,
});

describe('conflicts', () => {
  it('[R-CLM-004, R-CLM-022] refuses a slot overlapping an assignment in any department', () => {
    const other = { ...assignment(START - 30 * MS_PER_MINUTE, 60), unitId: 'other-unit' };
    expect(reason(baseInput({ booking: { ...emptyBooking, assignments: [other] } }))).toBe(
      'TIME_CONFLICT',
    );
  });
  it('[R-CLM-004] assignments separated by 2 x buffer or more do not overlap', () => {
    const before = assignment(START - 90 * MS_PER_MINUTE, 60);
    const after = assignment(end + 30 * MS_PER_MINUTE, 60, 'slot/b');
    const booking = { ...emptyBooking, assignments: [before, after] };
    const unitPolicy = { ...DEFAULT_UNIT_POLICY, dailyShiftCap: 5 };
    expect(reason(baseInput({ booking, unitPolicy }))).toBe('OK');
  });
  it('[R-CLM-003] refuses a slot overlapping a one-off busy interval', () => {
    const busy = [
      { kind: 'once' as const, startsAt: START + 10 * MS_PER_MINUTE, endsAt: end + 60_000 },
    ];
    expect(reason(baseInput({ booking: { ...emptyBooking, busy } }))).toBe('TIME_CONFLICT');
  });
  it('[R-CLM-003] expands a weekly pattern on the event date in the org time zone', () => {
    // START is Wednesday 10:00-10:50 PST.
    const hit = { ...emptyBooking, busy: [weekly(3, 9 * 60, 10 * 60 + 15)] };
    const miss = {
      ...emptyBooking,
      busy: [weekly(3, 12 * 60, 13 * 60), weekly(2, 9 * 60, 11 * 60)],
    };
    expect(reason(baseInput({ booking: hit }))).toBe('TIME_CONFLICT');
    expect(reason(baseInput({ booking: miss }))).toBe('OK');
  });
});

describe('conflicts (2)', () => {
  it('[R-CLM-003] respects the pattern date bounds and the half-open end', () => {
    const bounded = (extra: object) => ({ ...emptyBooking, busy: [weekly(3, 540, 660, extra)] });
    expect(reason(baseInput({ booking: bounded({ firstDate: '2027-03-11' }) }))).toBe('OK');
    expect(reason(baseInput({ booking: bounded({ lastDate: '2027-03-09' }) }))).toBe('OK');
    expect(
      reason(baseInput({ booking: bounded({ firstDate: '2027-03-10', lastDate: '2027-03-10' }) })),
    ).toBe('TIME_CONFLICT');
    const ends = { ...emptyBooking, busy: [weekly(3, 540, 600)] };
    const noBuffer = { ...DEFAULT_UNIT_POLICY, bufferMinutes: 0 };
    expect(reason(baseInput({ booking: ends, unitPolicy: noBuffer }))).toBe('OK');
  });
  it('[R-CLM-003] a pattern uses local time on both sides of a DST change', () => {
    // 2027-03-17 (Wed) is after spring-forward: 10:00 PDT = 17:00 UTC.
    const start = Date.UTC(2027, 2, 17, 17, 0);
    const slot = slotWith({ startsAt: start, endsAt: start + 50 * MS_PER_MINUTE });
    const event = { ...baseInput().event, startsAt: start, endsAt: slot.endsAt };
    const booking = { ...emptyBooking, busy: [weekly(3, 600, 660)] };
    expect(reason(baseInput({ slot, event, booking, now: start - MS_PER_DAY }))).toBe(
      'TIME_CONFLICT',
    );
  });
  it('[R-CLM-003] an event running past local midnight is checked against the next day too', () => {
    const start = Date.UTC(2027, 2, 11, 6, 30); // Wed 22:30 PST
    const slot = slotWith({ startsAt: start, endsAt: start + 120 * MS_PER_MINUTE }); // ends Thu 00:30
    const event = { ...baseInput().event, startsAt: start, endsAt: slot.endsAt };
    const booking = { ...emptyBooking, busy: [weekly(4, 0, 60)] };
    expect(reason(baseInput({ slot, event, booking, now: start - MS_PER_DAY }))).toBe(
      'TIME_CONFLICT',
    );
  });
});
