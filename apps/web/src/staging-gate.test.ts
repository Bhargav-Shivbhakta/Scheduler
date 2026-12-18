import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { functionsUrlProblems, rewriteProblems, type HostingConfig } from './staging-gate';

const read = (rel: string) =>
  JSON.parse(readFileSync(new URL(rel, import.meta.url), 'utf8')) as HostingConfig;
const main = read('../../../firebase.json');
const trial = read('../../../deploy/trial/firebase.json');

it('[R-SEC-066] the trial Hosting config carries every /api rewrite of the main one', () => {
  expect(rewriteProblems(main, trial)).toEqual([]);
});

it('[R-SEC-066] check:staging fails when a /api rewrite is missing or all are, and on a cross-origin address', () => {
  const without: HostingConfig = {
    hosting: { rewrites: [{ source: '**' }, ...trial.hosting.rewrites.slice(1)] },
  };
  expect(rewriteProblems(main, without)).toHaveLength(1);
  expect(rewriteProblems(main, { hosting: { rewrites: [{ source: '**' }] } })[0]).toMatch(
    /lacks 26/,
  );
  expect(
    functionsUrlProblems('https://us-central1-scheduler-9f248.cloudfunctions.net'),
  ).toHaveLength(1);
  expect(functionsUrlProblems('')).toEqual([]);
  expect(functionsUrlProblems(undefined)).toEqual([]);
});
