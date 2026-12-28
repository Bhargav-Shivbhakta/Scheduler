import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { DEFAULT_UNIT_POLICY as P } from './policy';
import { creditMinutesFor, lockTimeFor } from './timing';
import { MS_PER_DAY, MS_PER_MINUTE } from './types';

const T0 = Date.UTC(2027, 2, 10, 18, 0);
const credit = (minutes: number) => creditMinutesFor(T0, T0 + minutes * MS_PER_MINUTE, P);

describe('creditMinutesFor', () => {
  it('[R-STF-011, R-STF-012] 50 minutes plus buffers is 80, credited as 90', () => {
    expect(credit(50)).toBe(90);
  });
  it('[R-STF-015] 75 minutes plus buffers is 105, credited as 120', () => {
    expect(credit(75)).toBe(120);
  });
  it('[R-STF-016] 60 minutes plus buffers is exactly 90, with no extra rounding', () => {
    expect(credit(60)).toBe(90);
  });
  it('rejects empty, negative and fractional-minute events', () => {
    expect(() => creditMinutesFor(T0, T0, P)).toThrow();
    expect(() => creditMinutesFor(T0, T0 - 1, P)).toThrow();
    expect(() => creditMinutesFor(T0, T0 + 1500, P)).toThrow();
    expect(() => creditMinutesFor(T0, Number.NaN, P)).toThrow();
  });
  it('[R-STF-011] property: multiple of 30, covers length plus buffers, less than 30 extra', () => {
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 600 }), (m) => {
        const c = credit(m);
        expect(c % 30).toBe(0);
        expect(c).toBeGreaterThanOrEqual(m + 30);
        expect(c).toBeLessThan(m + 30 + 30);
      }),
    );
  });
});

const start = T0 + 20 * MS_PER_DAY;

describe('lockTimeFor', () => {
  it('[R-EXM-002] locks exactly lockDays before the start', () => {
    expect(lockTimeFor(start, T0, P).lockAt).toBe(start - 7 * MS_PER_DAY);
    expect(lockTimeFor(start, T0, { lockDays: 3 }).lockAt).toBe(start - 3 * MS_PER_DAY);
  });
  it('[R-EXM-002, R-EXM-009] posting more than 7 days ahead is not short notice', () => {
    expect(lockTimeFor(start, T0, P).shortNotice).toBe(false);
  });
  it('[R-EXM-009] posting 7 days ahead or less is short notice (lockAt <= now), more than 7 days is not', () => {
    expect(lockTimeFor(T0 + 7 * MS_PER_DAY - 1, T0, P).shortNotice).toBe(true);
    expect(lockTimeFor(T0 + 7 * MS_PER_DAY, T0, P).shortNotice).toBe(true);
    expect(lockTimeFor(T0 + 7 * MS_PER_DAY + 1, T0, P).shortNotice).toBe(false);
    expect(lockTimeFor(T0 + 1, T0, P).shortNotice).toBe(true);
  });
  it('[R-EXM-013] rejects a start that is not in the future', () => {
    expect(() => lockTimeFor(T0, T0, P)).toThrow(/past/);
    expect(() => lockTimeFor(T0 - 1, T0, P)).toThrow(/past/);
    expect(() => lockTimeFor(Number.NaN, T0, P)).toThrow();
  });
  it('[R-EXM-002, R-EXM-009] property: lockAt precedes start; short notice iff lockAt is past', () => {
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 30 * MS_PER_DAY }), (ahead) => {
        const r = lockTimeFor(T0 + ahead, T0, P);
        expect(r.lockAt).toBe(T0 + ahead - 7 * MS_PER_DAY);
        expect(r.shortNotice).toBe(r.lockAt <= T0);
      }),
    );
  });
});
