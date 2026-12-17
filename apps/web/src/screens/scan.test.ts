import { expect, it } from 'vitest';
import { S } from '../copy';
import { digitsOf, fallbackText, SCAN_TIMEOUT_MS } from './scan-text';

it('P-47: a scan counts only when it holds exactly six digits', () => {
  expect(digitsOf('482913')).toBe('482913');
  expect(digitsOf('code=482913')).toBe('482913');
  expect(digitsOf('48291')).toBeUndefined();
  expect(digitsOf('4829134')).toBeUndefined();
  expect(digitsOf('https://example.invalid')).toBeUndefined();
});

it('P-47: the scanner gives up after 15 seconds and each way out has its own sentence', () => {
  expect(SCAN_TIMEOUT_MS).toBe(15_000);
  expect(fallbackText('manual')).toBeUndefined();
  expect(fallbackText('denied')).toBe(S.checkin.scanDenied);
  expect(fallbackText('timeout')).toBe(S.checkin.scanTimeout);
  expect(fallbackText('error')).toBe(S.checkin.scanFailed);
  expect(fallbackText('unsupported')).toBe(S.checkin.scanUnsupported);
});
