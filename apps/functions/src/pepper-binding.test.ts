import { readdirSync, readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

const files = readdirSync(__dirname).filter((f) => f.endsWith('.ts') && !f.includes('.test.'));
const text = (f: string) => readFileSync(`${__dirname}/${f}`, 'utf8');

it('[R-ACC-023] the pepper is bound to the functions that use it, never globally', () => {
  expect(files).not.toContain('global-options.ts');
  expect(files.filter((f) => text(f).includes('setGlobalOptions'))).toEqual([]);
  const index = text('index.ts');
  expect(index).toMatch(/appoint: onCall\(grantOptions/);
  expect(index).toMatch(/grant: onCall\(grantOptions/);
  expect(text('import-callables.ts')).toMatch(
    /commit: onCall\(\{ \.\.\.options, secrets: \[trialPepper\]/,
  );
});

it('[R-ACC-023] a function that takes no role grant does not bind the pepper', () => {
  for (const f of ['units', 'orgs', 'attendance-functions.ts', 'reports-functions.ts'])
    expect(f.endsWith('.ts') ? text(f) : '').not.toContain('trialPepper');
});
