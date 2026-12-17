import { expect, it } from 'vitest';
import type { ImportError } from './errors';
import { csvOf, xlsxOf } from './fixtures.fakes';
import { MAX_FILE_BYTES, MAX_ROWS } from './limits';
import { parseTable } from './table';
const text = (s: string): Uint8Array => new TextEncoder().encode(s);
const code = (fn: () => unknown): string => {
  try {
    fn();
  } catch (e) {
    return (e as ImportError).code;
  }
  return 'none';
};

it('[R-IMP-001] reads a CSV and an XLSX the same way', () => {
  const rows = [
    ['Subject', 'Catalog'],
    ['CS', '1'],
  ];
  expect(parseTable(xlsxOf(rows))).toEqual(parseTable(csvOf(rows)));
});
it('[R-IMP-014] refuses an empty file, one over 5 MB and a headerless sheet', () => {
  expect(code(() => parseTable(new Uint8Array()))).toBe('BAD_FILE');
  expect(code(() => parseTable(new Uint8Array(MAX_FILE_BYTES + 1)))).toBe('FILE_TOO_LARGE');
  expect(code(() => parseTable(text(',,\n1,2,3')))).toBe('BAD_FILE');
});
it('[R-IMP-014] refuses more than 20 000 data rows', () => {
  const body = 'subject,catalog\n' + 'a,b\n'.repeat(MAX_ROWS + 1);
  expect(code(() => parseTable(text(body)))).toBe('TOO_MANY_ROWS');
});
