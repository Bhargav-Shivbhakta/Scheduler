import { expect, it } from 'vitest';
import { allowImportField } from './trail';
import { weekly } from './booking-record';

it('[R-IMP-016] a busy block is a weekly pattern with no dates, and a bad one is refused', () => {
  const block = weekly({ isoWeekday: 3, startMinute: 600, endMinute: 660 });
  expect(block).toEqual({ kind: 'weekly', isoWeekday: 3, startMinute: 600, endMinute: 660 });
  expect(() => weekly({ isoWeekday: 9, startMinute: 600, endMinute: 660 })).toThrow();
  expect(JSON.stringify(Array(40).fill(block)).length).toBeLessThan(100_000);
});

it('[R-IMP-017] an import entry may carry counts and codes, and never a name, id value or grade', () => {
  for (const ok of ['rows', 'added', 'removed', 'importId', 'termId'])
    expect(allowImportField(ok)).toBe(true);
  for (const no of ['email', 'displayName', 'facultyId', 'grade', 'studentId'])
    expect(allowImportField(no)).toBe(false);
});
