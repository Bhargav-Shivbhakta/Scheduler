import { expect, it } from 'vitest';
import { S } from '../copy';
import { ApiError, errorMessage, toApiError } from './errors';
import { ERROR_CODES } from './types';

const ALL = [...ERROR_CODES, 'NETWORK', 'UNKNOWN'] as const;
const REASONS = Object.keys(S.errors.reasons);

it.each(ALL)('[R-UX-011] %s has its own plain sentence, never the raw code', (code) => {
  const text = errorMessage(code);
  const template = (S.errors as unknown as Record<string, string>)[code] ?? '';
  expect(text).toBe(template.replace(' of {limit}', ''));
  expect(text).not.toContain(code);
  expect(text).not.toMatch(/[A-Z]{3,}_[A-Z_]+/);
  expect(text).toMatch(/[.]$/);
  expect(text).not.toContain('!');
});

it('[R-UX-011] HOUR_CAP_SOFT names the limit when the server sends it', () => {
  expect(errorMessage('HOUR_CAP_SOFT', undefined, 1200)).toContain('weekly limit of 20 hours,');
});

it.each(REASONS)('[R-UX-011] reason %s is a plain sentence', (reason) => {
  const text = errorMessage('NOT_ELIGIBLE', reason);
  expect(text).toBe((S.errors.reasons as Record<string, string>)[reason]);
  expect(text).not.toContain(reason);
});

it('[R-UX-011] an unknown server code shows the generic sentence, not the code', () => {
  expect(errorMessage('SOMETHING_NEW')).toBe(S.errors.UNKNOWN);
  expect(errorMessage('NOT_ELIGIBLE', 'MADE_UP_REASON')).toBe(S.errors.NOT_ELIGIBLE);
});

it('[R-UX-011] the error object carries the sentence as its message', () => {
  const error = new ApiError('SLOT_TAKEN');
  expect(error.message).toBe(S.errors.SLOT_TAKEN);
  expect(error.code).toBe('SLOT_TAKEN');
});

it('adds the wait to a rate-limit refusal, rounded up to whole seconds', () => {
  const waiting = (ms: number) => new ApiError('RATE_LIMITED', { retryAfterMs: ms });
  expect(waiting(2500).message).toBe(`${S.errors.RATE_LIMITED} Try again in 3 seconds.`);
  expect(waiting(1).message).toBe(`${S.errors.RATE_LIMITED} Try again in 1 second.`);
  expect(new ApiError('RATE_LIMITED').message).toBe(S.errors.RATE_LIMITED);
  expect(new ApiError('BUSY_RETRY', { retryAfterMs: 1000 }).message).toBe(S.errors.BUSY_RETRY);
});

it('turns any thrown value into an ApiError', () => {
  expect(toApiError(new TypeError('failed')).code).toBe('NETWORK');
  expect(toApiError(new Error('x')).code).toBe('UNKNOWN');
  expect(toApiError('x').code).toBe('UNKNOWN');
  const known = new ApiError('CODE_INVALID');
  expect(toApiError(known)).toBe(known);
});

it('error messages never reveal another person or an amount of hours', () => {
  for (const code of ALL) {
    // The one approved sentence that names the university's address domain (Legal L3 4.2).
    // And the file limit of 20,000 rows, a fixed limit and not a person's amount (Legal L3C).
    const text = errorMessage(code)
      .replace('@sdsu.edu', 'the university')
      .replace('20,000', 'many');
    expect(text).not.toMatch(/@|\d{3,}/);
  }
});
