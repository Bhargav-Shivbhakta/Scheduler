import { expect, it } from 'vitest';
import { findFacultyIds } from './staff-numbers';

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

it('[R-PRV-003] flags dashed 3-3-3 and 3-2-4 groups but not phone numbers or the example', () => {
  const g333 = [n('100', '-019'), '-046'].join('');
  const g324 = [n('824', '-11'), '-3597'].join('');
  const phone = [n('619', '-594'), '-5200'].join('');
  const example = ['123', '456', '789'].join('-');
  expect(check(`id ${g333}`)).toHaveLength(1);
  expect(check(`ssn-style ${g324}.`)).toHaveLength(1);
  expect(check(`call ${phone}`)).toEqual([]);
  expect(check(`ok ${example}`)).toEqual([]);
});

it('[R-PRV-003] flags digits next to an id or emplid label, however written', () => {
  const nine = n('82411', '3597');
  for (const text of [
    `id-${nine}`,
    `ID ${nine}`,
    `emplid: ${nine}`,
    `user_id=${nine}`,
    `EmplID#${nine}`,
  ]) {
    expect(check(text), text).toHaveLength(1);
  }
  expect(check(`ID ${n('824', ' 113')} 597`)).toHaveLength(1);
  expect(check('id-123456789')).toEqual([]);
});

it('[R-PRV-003] does not flag spaced lists of short numbers such as viewport widths', () => {
  expect(check('viewports 360 390 412 768')).toEqual([]);
  expect(check('sizes 192 512 768 and id 42')).toEqual([]);
  expect(check('240x320 320x568 1920x1080 3840x2160')).toEqual([]);
  expect(check('width 360 390 412')).toEqual([]);
});
