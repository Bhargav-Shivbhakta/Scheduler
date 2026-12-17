import type { ImportDeps, JobQuery } from '@scheduler/engine-import';
import { expect, it } from 'vitest';
import { runImportSweep, systemCtx } from './import-jobs';

const NOW = new Date('2027-02-01T12:00:00.000Z');
/** A store with nothing in it: every term is missing, so nothing is due. */
const deps = {
  runtime: {
    transact: (fn: (s: unknown) => Promise<unknown>) =>
      fn({
        tx: { get: () => Promise.resolve(undefined), list: () => Promise.resolve([]) },
        now: () => NOW,
        newId: () => 'x',
      }),
  },
} as unknown as ImportDeps;

it('the sweep asks for jobs expired now and commits stuck for over an hour', async () => {
  const asked: unknown[] = [];
  const query: JobQuery = {
    expired: (nowIso) => (asked.push(nowIso), Promise.resolve([])),
    filesLeft: () => Promise.resolve([]),
    stuck: (before) => (
      asked.push(before),
      Promise.resolve([{ orgId: 'o', unitId: 'u', importId: 'i' }])
    ),
  };
  const out = await runImportSweep(deps, query, NOW);
  expect(asked).toEqual(['2027-02-01T12:00:00.000Z', '2027-02-01T11:00:00.000Z']);
  expect(out).toMatchObject({ abandoned: 0, resumed: 0, failed: 0 });
});

it('[R-IMP-019] the scheduled jobs act as a system unit admin of exactly one unit', () => {
  expect(systemCtx('o1', 'u1')).toEqual({
    orgId: 'o1',
    pid: 'system',
    oa: false,
    units: { u1: ['unit_admin'] },
  });
});
