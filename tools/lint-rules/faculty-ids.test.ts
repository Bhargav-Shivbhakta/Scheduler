import { expect, it } from 'vitest';
import { findFacultyIds } from './faculty-ids';

const n = (a: string, b: string): string => a + b; // split so this file holds no 9-digit literal
const check = (text: string | null, path = 'docs/a.md') => findFacultyIds({ path, text });

it('[R-PRV-003] flags nine-digit numbers with line numbers', () => {
  const hits = check(`ok\nid ${n('98765', '4321')} here\nand ${n('10020', '0300')}.0`);
  expect(hits.map((h) => h.line)).toEqual([2, 3]);
});

it('[R-PRV-003] allows the documented example and other lengths', () => {
  expect(check('example 123456789 and 123456789.0')).toEqual([]);
  expect(check('1234567 12345678 1234567890 a123456789 ')).toEqual([]);
});

it('[R-PRV-003] skips binary files and lockfiles', () => {
  expect(check(null)).toEqual([]);
  expect(check(`x ${n('98765', '4321')} y`, 'pnpm-lock.yaml')).toEqual([]);
});
