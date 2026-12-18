import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import {
  functionsUrlProblems,
  headerProblems,
  rewriteProblems,
  type HostingConfig,
} from './staging-gate';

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

it('[R-SEC-066] the trial /api/** responses are never cached and expose Date; check:staging fails without them', () => {
  expect(headerProblems(main, trial)).toEqual([]);
  const bare: HostingConfig = { hosting: { rewrites: trial.hosting.rewrites } };
  expect(headerProblems(main, bare)).toHaveLength(2);
  const partial: HostingConfig = {
    hosting: {
      rewrites: trial.hosting.rewrites,
      headers: [{ source: '/api/**', headers: [{ key: 'Cache-Control', value: 'no-store' }] }],
    },
  };
  expect(headerProblems(main, partial)[0]).toMatch(/Access-Control-Expose-Headers/);
});
