import { describe, expect, it } from 'vitest';
import { AuditError, isAuditError } from './index';
import { alreadyExists, invalidInput, permissionDenied } from './errors';
import { cleanSnapshot, denyAllFields } from './sanitize';

describe('snapshot cleaning', () => {
  it('copies a plain object and does not share nested objects with the input', () => {
    const input = { a: { b: [1, { c: 'x' }] } };
    const out = cleanSnapshot(input, 'value', () => true);
    expect(out).toEqual(input);
    expect(out.a).not.toBe(input.a);
  });

  it('a read log has no fields to allow: the deny-all allow-list refuses every field', () => {
    expect(denyAllFields('anything')).toBe(false);
    expect(cleanSnapshot({}, 'value', denyAllFields)).toEqual({});
    expect(() => cleanSnapshot({ a: 1 }, 'value', denyAllFields)).toThrow(AuditError);
  });
});

describe('typed errors', () => {
  it('carry a code and a plain message, and are recognised by isAuditError', () => {
    expect(invalidInput('x').code).toBe('INVALID_INPUT');
    expect(permissionDenied().code).toBe('PERMISSION_DENIED');
    expect(permissionDenied().message).toBe('You do not have access to this.');
    expect(alreadyExists('x').code).toBe('ALREADY_EXISTS');
    expect(isAuditError(alreadyExists('x'))).toBe(true);
    expect(isAuditError(new Error('x'))).toBe(false);
  });
});
