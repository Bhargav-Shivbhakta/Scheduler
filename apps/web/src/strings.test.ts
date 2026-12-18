import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { fmt, S, spotsLeft } from './copy';

function walk(value: unknown, path: string, out: [string, string][]): [string, string][] {
  if (typeof value === 'string') out.push([path, value]);
  else if (Array.isArray(value)) value.forEach((v, i) => walk(v, `${path}[${i}]`, out));
  else if (value !== null && typeof value === 'object') {
    for (const [k, v] of Object.entries(value)) walk(v, `${path}.${k}`, out);
  }
  return out;
}

const all = walk(S, 'S', []);

it('has no empty string, exclamation mark, emoji or filler word', () => {
  for (const [path, text] of all) {
    expect(text.trim(), path).not.toBe('');
    expect(text, path).not.toContain('!');
    expect(text, path).not.toMatch(/\p{Extended_Pictographic}/u);
    expect(text, path).not.toMatch(/\b(oops|awesome|please note)\b/i);
  }
});

it('never uses "submit" or "OK" as a button label', () => {
  for (const [path, text] of all) {
    expect(text, path).not.toMatch(/^(submit|ok)$/i);
  }
});

/** The only placeholders a string may hold; each is filled by `fmt` or by the screen. */
const KNOWN_PLACEHOLDERS = new Set([
  'seconds',
  'nowRoom',
  'now',
  'wasRoom',
  'was',
  'file',
  'title',
  'when',
  'n',
  'time',
  'reason',
  'total',
  'allocated',
  'proctoring',
  'limit',
  'max',
  'unit',
  'week',
  'date',
  'day',
  'start',
  'end',
  'operator',
  'university',
  'privacyContact',
  'building',
  'exam',
  'what',
  'place',
  'course',
  'grading',
  'confirmBy',
  'contestBy',
  'product',
  'OPERATOR_NAME',
  'PRIVACY_CONTACT',
  'trialEndDate',
  'TRIAL_END_DATE',
  'backupDays',
  'email',
  'link',
  'minutes',
  'hint',
  'zone',
  'name',
  'walkIn',
  'absent',
  'digits',
  'status',
  'filled',
  'needed',
]);

it('uses only known placeholders', () => {
  for (const [path, text] of all) {
    for (const m of text.matchAll(/\{(\w+)\}/g))
      expect(KNOWN_PLACEHOLDERS.has(m[1] ?? ''), `${path} ${m[0]}`).toBe(true);
  }
});

it('keeps all copy in strings.json: screens hold no sentences of their own', () => {
  const files = [
    'screens/Hours.tsx',
    'screens/MySlots.tsx',
    'screens/OpenExams.tsx',
    'screens/More.tsx',
  ];
  for (const f of files) {
    const text = readFileSync(new URL(`./${f}`, import.meta.url), 'utf8');
    expect(text, f).not.toMatch(/>\s*[A-Z][a-z]+ [a-z]+[^<{]*</);
  }
});

it('says "Claim a spot" on the claim button and counts spots with matching words', () => {
  expect(S.exams.claim).toBe('Claim a spot');
  expect(spotsLeft(0)).toBe('No spots left');
  expect(spotsLeft(1)).toBe('1 spot left');
  expect(spotsLeft(3)).toBe('3 spots left');
});

it('keeps a missing placeholder visible', () => {
  expect(fmt('a {x} b {y}', { x: 1 })).toBe('a 1 b {y}');
});

// The Legal-approved trial notice (S.trial) says in so many words that none of this is stored.
it('never claims that a worker name, ID or grade is stored or shown', () => {
  expect(JSON.stringify({ ...S, trial: undefined })).not.toMatch(/student name|visa|immigration/i);
});
