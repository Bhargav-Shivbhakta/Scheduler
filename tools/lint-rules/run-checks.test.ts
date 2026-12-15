import { expect, it } from 'vitest';
import { formatViolation, runChecks } from './run-checks';

it('[R-CODE-011] runs every check and skips design-system for the engine word check', () => {
  const files = [
    { path: 'engines/a/x.ts', text: 'exam' },
    { path: 'design-system/x.csv', text: ['98765', '4321'].join('') },
    { path: 'design-system/ok.ts', text: 'exam professor' },
  ];
  const out = runChecks(files);
  expect(out.map((v) => v.check).sort()).toEqual([
    'faculty-ids',
    'forbidden-files',
    'forbidden-words',
  ]);
  expect(formatViolation(out[0] ?? { check: '', file: '', message: '' })).toMatch(
    /^\[[a-z-]+\] [\w/.-]+(:\d+)?: /,
  );
});
