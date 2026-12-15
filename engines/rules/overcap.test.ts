import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { decideOverCap } from './overcap';
import type { OverCapInput } from './overcap';

const input = (over: Partial<OverCapInput> = {}): OverCapInput => ({
  allocatedMinutes: 840,
  workMinutes: 270,
  slotMinutes: 90,
  softWeeklyMinutes: 1200,
  hardWorkWeeklyMinutes: 1200,
  requestExpiresAt: 2_000_000,
  now: 1_000_000,
  ...over,
});

describe('decideOverCap', () => {
  it('lowers grading so allocated plus work equals the soft limit', () => {
    expect(decideOverCap(input())).toEqual({
      ok: true,
      newAllocatedMinutes: 840,
      reducedByMinutes: 0,
    });
    expect(decideOverCap(input({ allocatedMinutes: 1000 }))).toEqual({
      ok: true,
      newAllocatedMinutes: 840,
      reducedByMinutes: 160,
    });
  });
  it('never raises the allocation', () => {
    expect(decideOverCap(input({ allocatedMinutes: 100 }))).toEqual({
      ok: true,
      newAllocatedMinutes: 100,
      reducedByMinutes: 0,
    });
  });
  it('allows an allocation of zero when work fills the limit exactly', () => {
    expect(decideOverCap(input({ workMinutes: 1110, allocatedMinutes: 600 }))).toEqual({
      ok: true,
      newAllocatedMinutes: 0,
      reducedByMinutes: 600,
    });
  });
  it('[R-HRS-034] refuses when work alone passes the hard limit', () => {
    expect(decideOverCap(input({ workMinutes: 1111 }))).toEqual({
      ok: false,
      reason: 'HOUR_CAP_HARD',
    });
  });
});

describe('decideOverCap (2)', () => {
  it('refuses when work alone passes a soft limit below the hard limit', () => {
    const r = decideOverCap(
      input({ workMinutes: 900, softWeeklyMinutes: 960, hardWorkWeeklyMinutes: 1200 }),
    );
    expect(r).toEqual({ ok: false, reason: 'WORK_EXCEEDS_SOFT_LIMIT' });
  });
  it('property: an approval leaves allocated + work within the soft limit and never increases allocation', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 1500 }),
        fc.integer({ min: 0, max: 1300 }),
        fc.integer({ min: 30, max: 300 }),
        (a, w, s) => {
          const r = decideOverCap(input({ allocatedMinutes: a, workMinutes: w, slotMinutes: s }));
          if (!r.ok) return;
          expect(r.newAllocatedMinutes).toBeLessThanOrEqual(a);
          expect(r.newAllocatedMinutes).toBeGreaterThanOrEqual(0);
          expect(r.newAllocatedMinutes + w + s).toBeLessThanOrEqual(1200);
          expect(r.reducedByMinutes).toBe(a - r.newAllocatedMinutes);
        },
      ),
    );
  });
});
