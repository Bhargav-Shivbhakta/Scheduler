import { describe, expect, it } from 'vitest';
import { allowImportField } from './trail';
import { withImported, weekly } from './booking-record';
import type { BookingRecord } from './booking-record';

const existing: BookingRecord = {
  assignments: [{ slot: 's1' }],
  busyIntervals: [],
  enrolledOfferingIds: ['old'],
  pendingSurveyCount: 2,
  activeHold: { slot: 's2' },
  holdsDayKey: '2026-12-01',
  holdsToday: 1,
  version: 4,
  updatedAt: '2026-12-01T00:00:00.000Z',
  updatedBy: 'p1',
};

describe('booking record merge', () => {
  it('[R-IMP-015] replaces only busyIntervals and enrolledOfferingIds', () => {
    const busy = [weekly({ isoWeekday: 1, startMinute: 540, endMinute: 600 })];
    const out = withImported(existing, busy, ['b', 'a'], '2026-12-16T00:00:00.000Z');
    expect(out).toMatchObject({
      assignments: existing.assignments,
      pendingSurveyCount: 2,
      activeHold: { slot: 's2' },
      holdsDayKey: '2026-12-01',
      holdsToday: 1,
      version: 5,
      busyIntervals: busy,
      enrolledOfferingIds: ['a', 'b'],
    });
  });

  it('[R-IMP-015] a person with no record gets an empty one with only the imported fields set', () => {
    const out = withImported(undefined, [], ['x'], '2026-12-16T00:00:00.000Z');
    expect(out).toMatchObject({ assignments: [], activeHold: null, holdsToday: 0, version: 1 });
    expect(out.enrolledOfferingIds).toEqual(['x']);
  });

  it('[R-IMP-016] a busy block is a weekly pattern with no dates, and a bad one is refused', () => {
    const block = weekly({ isoWeekday: 3, startMinute: 600, endMinute: 660 });
    expect(block).toEqual({ kind: 'weekly', isoWeekday: 3, startMinute: 600, endMinute: 660 });
    expect(() => weekly({ isoWeekday: 9, startMinute: 600, endMinute: 660 })).toThrow();
    expect(JSON.stringify(Array(40).fill(block)).length).toBeLessThan(100_000);
  });
});

describe('import audit fields', () => {
  it('[R-IMP-017] an import entry may carry counts and codes, and never a name, id value or grade', () => {
    for (const ok of ['rows', 'added', 'removed', 'importId', 'termId'])
      expect(allowImportField(ok)).toBe(true);
    for (const no of ['email', 'displayName', 'facultyId', 'grade', 'studentId'])
      expect(allowImportField(no)).toBe(false);
  });
});
