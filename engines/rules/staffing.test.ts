import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { DEFAULT_UNIT_POLICY as P } from './policy';
import { requiredSlots } from './staffing';
import { isRulesError } from './errors';

const tier = (n: number) => requiredSlots(n, 1, 0, P);

describe('requiredSlots', () => {
  it('[R-STF-001] 1-30 students need 1 slot', () => {
    expect([1, 15, 30].map(tier)).toEqual([1, 1, 1]);
  });
  it('[R-STF-002] 31-70 students need 2 slots', () => {
    expect([31, 50, 70].map(tier)).toEqual([2, 2, 2]);
  });
  it('[R-STF-003] 71-110 students need 3 slots', () => {
    expect([71, 90, 110].map(tier)).toEqual([3, 3, 3]);
  });
  it('[R-STF-004] 111 or more students need 4 slots', () => {
    expect([111, 500, 100000].map(tier)).toEqual([4, 4, 4]);
  });
  it('[R-STF-005] tier boundaries are exact', () => {
    expect([30, 31, 70, 71, 110, 111].map(tier)).toEqual([1, 2, 2, 3, 3, 4]);
  });
  it('[R-STF-007] the host is not counted: slots depend only on head count, rooms, extra', () => {
    expect(requiredSlots(30, 1, 0, P)).toBe(1);
  });
  it('[R-STF-008] split rooms get at least one slot each', () => {
    expect(requiredSlots(20, 3, 0, P)).toBe(3);
    expect(requiredSlots(100, 2, 0, P)).toBe(3);
    expect(requiredSlots(40, 2, 0, P)).toBe(2);
  });
  it('[R-STF-009] extra slots add and negative extra is rejected', () => {
    expect(requiredSlots(20, 1, 2, P)).toBe(3);
    expect(() => requiredSlots(20, 1, -1, P)).toThrow();
    try {
      requiredSlots(20, 1, -1, P);
    } catch (e) {
      expect(isRulesError(e) && e.code).toBe('INVALID_INPUT');
    }
  });
});

describe('requiredSlots (2)', () => {
  it('[R-STF-014] the Spring 2027 forecast yields 78 slots per round', () => {
    expect(15 * tier(20) + 21 * tier(50) + 7 * tier(90)).toBe(78);
  });
  it('rejects bad head counts, room counts and a policy with no matching tier', () => {
    expect(() => requiredSlots(0, 1, 0, P)).toThrow();
    expect(() => requiredSlots(1.5, 1, 0, P)).toThrow();
    expect(() => requiredSlots(10, 0, 0, P)).toThrow();
    expect(() => requiredSlots(10, 1, 0, { tiers: [{ maxHeadcount: 5, slots: 1 }] })).toThrow();
  });
  it('[R-STF-005, R-STF-008, R-STF-009] property: monotone, never below rooms, extra adds exactly', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 400 }),
        fc.integer({ min: 1, max: 6 }),
        fc.integer({ min: 0, max: 5 }),
        (h, r, x) => {
          const base = requiredSlots(h, r, 0, P);
          expect(base).toBeGreaterThanOrEqual(r);
          expect(base).toBeGreaterThanOrEqual(requiredSlots(h, 1, 0, P));
          expect(requiredSlots(h, r, x, P)).toBe(base + x);
          expect(requiredSlots(h + 1, r, 0, P)).toBeGreaterThanOrEqual(base);
        },
      ),
    );
  });
});
