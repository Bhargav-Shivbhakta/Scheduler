import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { checkEligibility } from './eligibility';
import { DEFAULT_UNIT_POLICY } from './policy';
import {
  assignment,
  baseInput,
  day,
  emptyBooking,
  MS_PER_HOUR,
  reason,
  START,
} from './testing.fixtures';

describe('caps', () => {
  it('[R-CLM-006] refuses a 4th claim in one week and allows the 3rd', () => {
    const three = [0, 1, 2].map((n) =>
      assignment(START - (n + 1) * 2 * MS_PER_HOUR - 4 * MS_PER_HOUR, 60, `s${n}`),
    );
    expect(
      reason(baseInput({ booking: { ...emptyBooking, assignments: three.slice(0, 2) } })),
    ).toBe('DAILY_CAP');
    const spread = [assignment(day(-1), 60, 'a'), assignment(day(1), 60, 'b')];
    expect(reason(baseInput({ booking: { ...emptyBooking, assignments: spread } }))).toBe('OK');
    const full = [
      assignment(day(-2), 60, 'a'),
      assignment(day(-1), 60, 'b'),
      assignment(day(1), 60, 'c'),
    ];
    expect(reason(baseInput({ booking: { ...emptyBooking, assignments: full } }))).toBe(
      'WEEKLY_CAP',
    );
  });
  it('[R-CLM-006] assignments in other weeks do not count', () => {
    const others = [
      assignment(day(-7), 60, 'a'),
      assignment(day(-8), 60, 'b'),
      assignment(day(7), 60, 'c'),
      assignment(day(8), 60, 'd'),
    ];
    expect(reason(baseInput({ booking: { ...emptyBooking, assignments: others } }))).toBe('OK');
  });
  it('[R-CLM-008] uses the unit policy caps', () => {
    const unitPolicy = { ...DEFAULT_UNIT_POLICY, weeklyClaimCap: 1 };
    const booking = { ...emptyBooking, assignments: [assignment(day(-1), 60)] };
    expect(reason(baseInput({ booking, unitPolicy }))).toBe('WEEKLY_CAP');
  });
});

describe('caps (2)', () => {
  it('[R-CLM-010] the weekly cap counts claims from every department', () => {
    const mk = (n: number, unitId: string) => ({ ...assignment(day(n), 60, `s${n}`), unitId });
    const booking = { ...emptyBooking, assignments: [mk(-2, 'u1'), mk(-1, 'u2'), mk(1, 'u3')] };
    expect(reason(baseInput({ booking }))).toBe('WEEKLY_CAP');
  });
  it('[R-CLM-007] refuses a 2nd shift on the same local day, but not the next day', () => {
    const early = assignment(START - 4 * MS_PER_HOUR, 60); // same Wednesday, 06:00 PST
    expect(reason(baseInput({ booking: { ...emptyBooking, assignments: [early] } }))).toBe(
      'DAILY_CAP',
    );
    const next = assignment(day(1), 60);
    expect(reason(baseInput({ booking: { ...emptyBooking, assignments: [next] } }))).toBe('OK');
  });
  it('[R-CLM-007] the day is the local day, not the UTC day', () => {
    // 23:30 PST Tue = 07:30 UTC Wed: UTC-same-day as START but a different local day.
    const lateTue = assignment(Date.UTC(2027, 2, 10, 7, 30), 30);
    expect(reason(baseInput({ booking: { ...emptyBooking, assignments: [lateTue] } }))).toBe('OK');
  });
  it('[R-CLM-006] property: refused iff the week already holds weeklyClaimCap claims', () => {
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 5 }), fc.integer({ min: 0, max: 5 }), (cap, held) => {
        const unitPolicy = { ...DEFAULT_UNIT_POLICY, weeklyClaimCap: cap, dailyShiftCap: 9 };
        const days = [-2, -1, 1, 2, 3].slice(0, held);
        const assignments = days.map((n) => assignment(day(n), 60, `s${n}`));
        const r = reason(baseInput({ booking: { ...emptyBooking, assignments }, unitPolicy }));
        expect(r).toBe(held >= cap ? 'WEEKLY_CAP' : 'OK');
      }),
    );
  });
});

describe('caps (3)', () => {
  it('[R-CLM-007] property: refused iff the day already holds dailyShiftCap shifts', () => {
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 3 }), fc.integer({ min: 0, max: 3 }), (cap, held) => {
        const unitPolicy = { ...DEFAULT_UNIT_POLICY, weeklyClaimCap: 9, dailyShiftCap: cap };
        const assignments = Array.from({ length: held }, (_, n) =>
          assignment(START - (n + 2) * 2 * MS_PER_HOUR, 60, `s${n}`),
        );
        const r = reason(baseInput({ booking: { ...emptyBooking, assignments }, unitPolicy }));
        expect(r).toBe(held >= cap ? 'DAILY_CAP' : 'OK');
      }),
    );
  });
});

const ledger = (allocatedMinutes: number, workMinutes: number) => ({
  allocatedMinutes,
  workMinutes,
});

describe('hours and surveys', () => {
  it('[R-HRS-002, R-HRS-019] no request up to exactly 20 hours; one over needs a request', () => {
    expect(checkEligibility(baseInput({ ledger: ledger(1110, 0) }))).toEqual({
      ok: true,
      needsOverCapRequest: false,
    });
    expect(checkEligibility(baseInput({ ledger: ledger(1111, 0) }))).toEqual({
      ok: true,
      needsOverCapRequest: true,
    });
    expect(checkEligibility(baseInput({ ledger: ledger(1140, 0) }))).toEqual({
      ok: true,
      needsOverCapRequest: true,
    });
  });
  it('[R-HRS-010] hours are the per-person totals passed in, so any department counts', () => {
    expect(checkEligibility(baseInput({ ledger: ledger(600, 600) }))).toMatchObject({
      needsOverCapRequest: true,
    });
    expect(checkEligibility(baseInput({ ledger: ledger(600, 510) }))).toMatchObject({
      needsOverCapRequest: false,
    });
  });
  it('[R-HRS-034] refuses when work alone would pass the hard limit, and never offers a request', () => {
    expect(reason(baseInput({ ledger: ledger(0, 1111) }))).toBe('HOUR_CAP_HARD');
    expect(reason(baseInput({ ledger: ledger(0, 1110) }))).toBe('OK');
    expect(reason(baseInput({ ledger: ledger(1200, 1111) }))).toBe('HOUR_CAP_HARD');
  });
  it('[R-HRS-034] a different org hard limit applies', () => {
    const orgPolicy = { softWeeklyMinutes: 1200, hardWorkWeeklyMinutes: 600, workweekStartDay: 1 };
    expect(reason(baseInput({ orgPolicy, ledger: ledger(0, 511) }))).toBe('HOUR_CAP_HARD');
  });
});

describe('hours and surveys (2)', () => {
  it('[R-CLM-011, R-SRV-007] refuses while a survey is pending, only when the survey flag is on', () => {
    const booking = { ...emptyBooking, pendingSurveyCount: 1 };
    expect(reason(baseInput({ booking }))).toBe('SURVEY_PENDING');
    expect(reason(baseInput({ booking, surveysEnabled: false }))).toBe('OK');
    expect(reason(baseInput({ booking: { ...emptyBooking, pendingSurveyCount: 0 } }))).toBe('OK');
  });
  it('[R-HRS-002, R-HRS-019] property: request needed iff allocated + work + credit > soft limit', () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 1200 }), fc.integer({ min: 0, max: 1100 }), (a, w) => {
        const r = checkEligibility(baseInput({ ledger: ledger(a, w) }));
        if (w + 90 > 1200) expect(r).toEqual({ ok: false, reason: 'HOUR_CAP_HARD' });
        else expect(r).toEqual({ ok: true, needsOverCapRequest: a + w + 90 > 1200 });
      }),
    );
  });
});

describe('approval mode', () => {
  it('skips only the soft limit and still applies every other check', () => {
    const over = { allocatedMinutes: 1200, workMinutes: 0 };
    expect(checkEligibility(baseInput({ ledger: over, mode: 'approval' }))).toEqual({
      ok: true,
      needsOverCapRequest: false,
    });
    expect(
      reason(baseInput({ ledger: { allocatedMinutes: 0, workMinutes: 1200 }, mode: 'approval' })),
    ).toBe('HOUR_CAP_HARD');
    expect(reason(baseInput({ isActiveMember: false, mode: 'approval' }))).toBe('NOT_MEMBER');
    expect(reason(baseInput({ now: START, mode: 'approval' }))).toBe('EVENT_STARTED');
  });
});
