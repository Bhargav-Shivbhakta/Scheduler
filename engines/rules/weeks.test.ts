import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { weekKeyFor } from './weeks';
import { isoWeekday, localDateKey, zonedToUtc } from './zone';
import { MS_PER_DAY } from './types';

const LA = 'America/Los_Angeles';

describe('weekKeyFor', () => {
  it('[R-CLM-009] uses ISO weeks, Monday to Sunday', () => {
    expect(weekKeyFor(Date.UTC(2027, 2, 8, 20), LA)).toBe('2027-W10'); // Mon
    expect(weekKeyFor(Date.UTC(2027, 2, 14, 20), LA)).toBe('2027-W10'); // Sun
    expect(weekKeyFor(Date.UTC(2027, 2, 15, 20), LA)).toBe('2027-W11'); // Mon
  });
  it('[R-CLM-009] an event counts in the week of its local start, not UTC', () => {
    // Sun 2027-03-14 23:30 PDT is Mon 06:30 UTC: local week W10, UTC week W11.
    const instant = Date.UTC(2027, 2, 15, 6, 30);
    expect(weekKeyFor(instant, LA)).toBe('2027-W10');
    expect(weekKeyFor(instant, 'UTC')).toBe('2027-W11');
  });
  it('[R-CLM-009] handles year boundaries (ISO year differs from calendar year)', () => {
    expect(weekKeyFor(Date.UTC(2027, 0, 1, 12), 'UTC')).toBe('2026-W53');
    expect(weekKeyFor(Date.UTC(2024, 11, 30, 12), 'UTC')).toBe('2025-W01');
    expect(weekKeyFor(Date.UTC(2027, 0, 4, 12), 'UTC')).toBe('2027-W01');
  });
  it('[R-CLM-009] stays correct across both DST transitions', () => {
    // US spring forward 2027-03-14 and fall back 2027-11-07.
    expect(weekKeyFor(Date.UTC(2027, 2, 14, 9, 59), LA)).toBe('2027-W10'); // 01:59 PST
    expect(weekKeyFor(Date.UTC(2027, 2, 14, 10, 1), LA)).toBe('2027-W10'); // 03:01 PDT
    expect(weekKeyFor(Date.UTC(2027, 10, 7, 8, 30), LA)).toBe('2027-W44'); // 01:30 PDT first pass
    expect(weekKeyFor(Date.UTC(2027, 10, 7, 9, 30), LA)).toBe('2027-W44'); // 01:30 PST second pass
    expect(weekKeyFor(Date.UTC(2027, 10, 8, 8, 30), LA)).toBe('2027-W45');
  });
  it('rejects an invalid time zone and instant', () => {
    expect(() => weekKeyFor(0, 'Not/AZone')).toThrow(/time zone/);
    expect(() => weekKeyFor(Number.NaN, 'UTC')).toThrow();
  });
});

describe('weekKeyFor (2)', () => {
  it('[R-CLM-009] property: consecutive local days share a week except across Monday', () => {
    fc.assert(
      fc.property(fc.integer({ min: Date.UTC(2025, 0, 1), max: Date.UTC(2030, 0, 1) }), (t) => {
        const a = weekKeyFor(t, LA);
        expect(a).toMatch(/^\d{4}-W(0[1-9]|[1-4]\d|5[0-3])$/);
        const [y1, w1] = a.split('-W').map(Number) as [number, number];
        const b = weekKeyFor(t + 7 * MS_PER_DAY, LA);
        const [y2, w2] = b.split('-W').map(Number) as [number, number];
        expect(y2 * 100 + w2).toBeGreaterThan(y1 * 100 + w1);
        expect(weekKeyFor(t, LA)).toBe(a);
      }),
    );
  });
});

describe('zone helpers', () => {
  it('converts local times to UTC, including across DST', () => {
    expect(zonedToUtc('2027-03-10', 600, LA)).toBe(Date.UTC(2027, 2, 10, 18, 0));
    expect(zonedToUtc('2027-03-15', 600, LA)).toBe(Date.UTC(2027, 2, 15, 17, 0));
    expect(zonedToUtc('2027-03-10', 1440, LA)).toBe(Date.UTC(2027, 2, 11, 8, 0));
    expect(localDateKey(Date.UTC(2027, 2, 11, 7, 59), LA)).toBe('2027-03-10');
    expect(localDateKey(Date.UTC(2027, 2, 11, 8, 0), LA)).toBe('2027-03-11');
    expect(isoWeekday('2027-03-14')).toBe(7);
    expect(isoWeekday('2027-03-08')).toBe(1);
  });
});
