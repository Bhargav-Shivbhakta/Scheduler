import { syncObjectHolds } from '@scheduler/engine-import';
import type { ImportDeps } from '@scheduler/engine-import';
import { expect, it } from 'vitest';
import { fileStore } from './import-files';
import { FakeGcsBucket } from './import-gcs.fakes';
import { HOLD_SYNC_SCHEDULE, runHoldSync } from './import-jobs';

const DAY = 86_400_000;
const REF = 'orgs/o1/imports/u1/f1';

/** Engine deps over the strict Cloud Storage fake; storage writes are recorded, not stored. */
function world(holds: readonly { category?: string }[]) {
  const gcs = new FakeGcsBucket();
  const written = new Map<string, object>();
  const scope = {
    tx: {
      get: () => Promise.resolve(undefined),
      set: (p: string, d: object) => written.set(p, d),
      delete: () => undefined,
      listWhere: () => Promise.resolve([]),
    },
    auditTx: {
      get: () => Promise.resolve(undefined),
      create: (p: string, d: object) => written.set(p, d),
    },
    now: () => new Date(gcs.nowMs),
    newId: () => `id${written.size}`,
  };
  const deps = {
    runtime: { transact: (fn: (s: unknown) => Promise<unknown>) => fn(scope) },
    files: fileStore(
      () => gcs,
      () => gcs.nowMs,
    ),
    holds: () => Promise.resolve(holds),
  } as unknown as ImportDeps;
  return { gcs, deps, written };
}

it('[R-IMP-020] the hourly job holds the file, so the 7-day lifecycle rule cannot delete it', async () => {
  const { gcs, deps } = world([{ category: 'imports' }]);
  gcs.put(REF, 'a,b\n', 'text/csv', gcs.nowMs - 8 * DAY);
  await syncObjectHolds(deps, new Date(gcs.nowMs).toISOString());
  expect(gcs.runLifecycle(gcs.nowMs, 7)).toEqual([]);
  expect(gcs.objects.has(REF)).toBe(true);
  expect(HOLD_SYNC_SCHEDULE).toBe('every 1 hours');
});
it('[R-IMP-020] after the hold ends the file is released, then deleted with a destruction record', async () => {
  const held = world([{}]);
  held.gcs.put(REF, 'a,b\n', 'text/csv', held.gcs.nowMs - 3 * DAY);
  const at = new Date(held.gcs.nowMs).toISOString();
  await syncObjectHolds(held.deps, at);
  const free = { ...held.deps, holds: () => Promise.resolve([]) } as ImportDeps;
  held.gcs.nowMs += 4 * DAY;
  const later = new Date(held.gcs.nowMs).toISOString();
  expect(await syncObjectHolds(free, later)).toEqual({ held: 0, released: 1, deleted: 1 });
  expect(held.gcs.objects.size).toBe(0);
  expect([...held.written.keys()].some((k) => k.includes('destruction'))).toBe(true);
});
it('[R-IMP-020] a failing hold sync is logged as an alert, never thrown', async () => {
  const { deps } = world([]);
  const broken = {
    ...deps,
    files: { ...deps.files, list: () => Promise.reject(new Error('DOWN')) },
  };
  const log: string[] = [];
  expect(await runHoldSync(broken as ImportDeps, new Date(), (m) => log.push(m))).toBeUndefined();
  expect(log).toEqual(['ALERT import hold sync failed']);
  const odd = { ...deps, files: { ...deps.files, list: () => Promise.reject('x') } };
  await runHoldSync(odd as ImportDeps, new Date(), (_m, d) => log.push(d.error ?? ''));
  expect(log[1]).toBe('x');
  expect(await runHoldSync(deps, new Date(), () => undefined)).toEqual({
    held: 0,
    released: 0,
    deleted: 0,
  });
});
