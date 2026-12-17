import { expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { S } from '../copy';
import { CONTEST_REASONS } from './types';

/** The reason codes in the engine's source, read as text so the web project stays separate. */
function engineReasons(): string[] {
  const source = readFileSync(
    new URL('../../../../engines/attendance/types.ts', import.meta.url),
    'utf8',
  );
  const list = /CONTEST_REASONS = \[([^\]]*)\]/.exec(source)?.[1] ?? '';
  return [...list.matchAll(/'([a-z_]+)'/g)].map((m) => m[1] ?? '');
}

it('[R-UX-049] C-10: the correction reasons are exactly the ones Attendance accepts', () => {
  expect(engineReasons()).toHaveLength(4);
  expect([...CONTEST_REASONS]).toEqual(engineReasons());
});

it('[R-UX-049] C-10: the two refusals of a correction have plain, neutral sentences', () => {
  for (const code of ['NOT_CONTESTABLE', 'WINDOW_CLOSED'] as const) {
    expect(S.errors[code]).toMatch(/coordinator\.$/);
    expect(S.errors[code]).not.toMatch(/fail|missed|fault|should have|too late|absent|no-show/i);
  }
});

it('[R-UX-049] C-10: each reason has a sentence, and none is about health, accommodation or status', () => {
  expect(Object.keys(S.contest.reasons).sort()).toEqual([...CONTEST_REASONS].sort());
  const text = Object.values(S.contest.reasons).join(' ');
  expect(text).not.toMatch(/health|medical|disab|accommodat|visa|immigra|family/i);
});
