import type { ImportDeps } from '@scheduler/engine-import';
import { beforeEach, expect, it, vi } from 'vitest';

const state = {
  blocked: new Set<string>(),
  failures: new Map<string, number>(),
  failing: new Set<string>(),
  applied: [] as string[],
};

vi.mock('@scheduler/engine-import', async (original) => ({
  ...(await original<object>()),
  removalsBlocked: (_d: unknown, at: { unitId: string }) =>
    Promise.resolve(state.blocked.has(at.unitId)),
  recordRemovalFailure: (_d: unknown, at: { unitId: string }) => {
    const n = (state.failures.get(at.unitId) ?? 0) + 1;
    state.failures.set(at.unitId, n);
    if (n >= 3) state.blocked.add(at.unitId);
    return Promise.resolve(n >= 3);
  },
  clearRemovalFailures: (_d: unknown, at: { unitId: string }) => {
    state.failures.delete(at.unitId);
    return Promise.resolve();
  },
  applyDueRemovals: (_c: unknown, path: string) => {
    const unit = path.split('/')[3] as string;
    if (state.failing.has(unit))
      return Promise.reject(Object.assign(new Error('x'), { code: 'WRONG_STATE' }));
    state.applied.push(unit);
    return Promise.resolve(state.applied.filter((u) => u === unit).length === 1 ? 2 : 0);
  },
}));

const { runDueRemovals } = await import('./import-jobs');
import type { DuePage, DueSource } from './import-jobs';

const NOW = new Date('2027-02-01T12:00:00.000Z');
const deps = {} as ImportDeps;
const term = (unitId: string) => ({ orgId: 'o1', unitId, termId: 't1' });

beforeEach(() => {
  state.blocked.clear();
  state.failures.clear();
  state.failing.clear();
  state.applied = [];
});

/** Pages of 200 due entries; a unit with 450 parked removals fills more than two pages. */
function pagedSource(
  units: readonly string[],
  perUnit: number,
): DueSource & { asked: (string | null)[] } {
  const all = units.flatMap((u) => Array.from({ length: perUnit }, () => term(u)));
  const asked: (string | null)[] = [];
  return {
    asked,
    due: (_today, limit, after): Promise<DuePage> => {
      asked.push(after);
      const from = after === null ? 0 : Number(after);
      const terms = all.slice(from, from + limit);
      return Promise.resolve({
        terms,
        next: from + limit < all.length ? String(from + limit) : null,
      });
    },
  };
}

it('[R-IMP-019] due removals run once per unit and term, reading every page', async () => {
  const source = pagedSource(['bad', 'u2', 'u3'], 450);
  state.failing.add('bad');
  const logged: string[] = [];
  const out = await runDueRemovals(deps, source, NOW, (m) => void logged.push(m));
  expect(source.asked).toHaveLength(7);
  expect(state.applied.filter((u) => u === 'u2')).toHaveLength(2);
  expect(state.applied).toContain('u3');
  expect(out).toEqual({ removed: 4, failed: 1, blocked: 0 });
  expect(logged).toEqual(['due removals failed']);
});
it('[R-IMP-019] a unit that fails three runs in a row is blocked with an ops alert, and the others keep running', async () => {
  const source = pagedSource(['bad', 'u2'], 1);
  state.failing.add('bad');
  const logged: string[] = [];
  const log = (m: string) => void logged.push(m);
  await runDueRemovals(deps, source, NOW, log);
  await runDueRemovals(deps, source, NOW, log);
  const third = await runDueRemovals(deps, source, NOW, log);
  expect(third.blocked).toBe(1);
  expect(logged.filter((m) => m === 'ALERT import removals blocked')).toHaveLength(1);
  const fourth = await runDueRemovals(deps, source, NOW, log);
  expect(fourth).toMatchObject({ failed: 0, blocked: 1 });
  expect(state.applied).toContain('u2');
});
it('[R-IMP-019] a success ends the streak of failures', async () => {
  state.failing.add('bad');
  const source = pagedSource(['bad'], 1);
  await runDueRemovals(deps, source, NOW, () => undefined);
  expect(state.failures.get('bad')).toBe(1);
  state.failing.clear();
  await runDueRemovals(deps, source, NOW, () => undefined);
  expect(state.failures.has('bad')).toBe(false);
});
it('[R-IMP-019] logging uses console.error by default', async () => {
  state.failing.add('bad');
  const seen: unknown[] = [];
  const original = console.error;
  console.error = (...a: unknown[]) => void seen.push(a);
  try {
    await runDueRemovals(deps, pagedSource(['bad'], 1), NOW);
  } finally {
    console.error = original;
  }
  expect(seen).toHaveLength(1);
});
