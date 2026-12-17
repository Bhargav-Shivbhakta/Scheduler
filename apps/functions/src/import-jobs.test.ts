import type { ImportDeps, JobQuery } from '@scheduler/engine-import';
import { expect, it } from 'vitest';
import { runDueRemovals, runImportSweep, systemCtx } from './import-jobs';
import type { DueSource } from './import-jobs';

const NOW = new Date('2027-02-01T12:00:00.000Z');
let transactions = 0;
/** A store with nothing in it: every term is missing, so nothing is due. */
const deps = {
  runtime: {
    transact: (fn: (s: unknown) => Promise<unknown>) => {
      transactions++;
      return fn({
        tx: { get: () => Promise.resolve(undefined), list: () => Promise.resolve([]) },
        now: () => NOW,
        newId: () => 'x',
      });
    },
  },
} as unknown as ImportDeps;

it('the sweep asks for jobs expired now and commits stuck for over an hour, per organization holds', async () => {
  const asked: unknown[] = [];
  const query: JobQuery = {
    expired: (nowIso) => (asked.push(nowIso), Promise.resolve([])),
    filesLeft: () => Promise.resolve([]),
    stuck: (before) => (
      asked.push(before),
      Promise.resolve([{ orgId: 'o', unitId: 'u', importId: 'i' }])
    ),
  };
  const out = await runImportSweep(deps, query, () => Promise.resolve([]), NOW);
  expect(asked).toEqual(['2027-02-01T12:00:00.000Z', '2027-02-01T11:00:00.000Z']);
  expect(out).toMatchObject({ abandoned: 0, stuck: 1 });
});

it('runs due removals as a system unit admin of one unit, once per unit and term', async () => {
  const ctx = systemCtx('o1', 'u1');
  expect(ctx).toEqual({ orgId: 'o1', pid: 'system', oa: false, units: { u1: ['unit_admin'] } });
  const source: DueSource = {
    due: (today) => {
      expect(today).toBe('2027-02-01');
      return Promise.resolve([
        { orgId: 'o1', unitId: 'u1', termId: 't1' },
        { orgId: 'o1', unitId: 'u1', termId: 't1' },
      ]);
    },
  };
  transactions = 0;
  expect(await runDueRemovals(deps, source, NOW)).toEqual({ removed: 0, failed: 0 });
  expect(transactions).toBe(1);
});

it('one failing unit is logged by code only and the others still run', async () => {
  const logged: Record<string, string>[] = [];
  const source: DueSource = {
    due: () =>
      Promise.resolve([
        { orgId: 'o1', unitId: '../bad', termId: 't1' },
        { orgId: 'o1', unitId: 'u2', termId: 't1' },
      ]),
  };
  const out = await runDueRemovals(deps, source, NOW, (_m, d) => void logged.push(d));
  expect(out).toEqual({ removed: 0, failed: 1 });
  expect(logged).toEqual([{ unit: 'o1/../bad', error: 'INVALID_INPUT' }]);
});

it('uses console.error when no logger is given', async () => {
  const source: DueSource = {
    due: () => Promise.resolve([{ orgId: 'o1', unitId: '../bad', termId: 't1' }]),
  };
  const original = console.error;
  const seen: unknown[] = [];
  console.error = (...a: unknown[]) => void seen.push(a);
  try {
    expect((await runDueRemovals(deps, source, NOW)).failed).toBe(1);
  } finally {
    console.error = original;
  }
  expect(seen).toHaveLength(1);
});
