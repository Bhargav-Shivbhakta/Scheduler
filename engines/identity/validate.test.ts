import { describe, expect, it } from 'vitest';
import { cleanName, cleanRows, requireId } from './validate';

const bad = (fn: () => unknown) => {
  try {
    fn();
  } catch (e) {
    return (e as { code?: string }).code;
  }
  return 'OK';
};

describe('input validation', () => {
  it('[R-SEC-014] cleans rows and drops repeated emails', () => {
    const rows = cleanRows([
      { email: ' A@B.test ', displayName: ' Ann ' },
      { email: 'a@b.test', displayName: 'Other' },
    ]);
    expect(rows).toEqual([{ emailLower: 'a@b.test', displayName: 'Ann' }]);
  });

  it('[R-SEC-014] rejects bad shapes with INVALID_INPUT', () => {
    expect(bad(() => cleanRows('x'))).toBe('INVALID_INPUT');
    expect(bad(() => cleanRows([]))).toBe('INVALID_INPUT');
    expect(bad(() => cleanRows(Array.from({ length: 201 }, () => ({}))))).toBe('INVALID_INPUT');
    expect(bad(() => cleanRows([null]))).toBe('INVALID_INPUT');
    expect(bad(() => cleanRows([[]]))).toBe('INVALID_INPUT');
    expect(bad(() => cleanRows([{ email: 'nope', displayName: 'A' }]))).toBe('INVALID_INPUT');
    expect(bad(() => cleanRows([{ email: 'a@b.test', displayName: '' }]))).toBe('INVALID_INPUT');
    expect(bad(() => cleanRows([{ email: 'a@b.test', displayName: 'A', visaStatus: 'x' }]))).toBe(
      'INVALID_INPUT',
    );
    expect(bad(() => cleanRows([{ email: 5, displayName: 5 }]))).toBe('INVALID_INPUT');
  });

  it('[R-SEC-014] validates IDs and names', () => {
    expect(requireId('abc_1-2', 'person')).toBe('abc_1-2');
    expect(bad(() => requireId('a/b', 'person'))).toBe('INVALID_INPUT');
    expect(bad(() => requireId('', 'person'))).toBe('INVALID_INPUT');
    expect(cleanName(' Dept ')).toBe('Dept');
    expect(bad(() => cleanName(' '))).toBe('INVALID_INPUT');
  });
});
