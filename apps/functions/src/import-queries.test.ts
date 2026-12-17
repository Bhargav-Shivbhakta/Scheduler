import { expect, it } from 'vitest';
import { sweepImports } from '@scheduler/engine-import';
import type { ImportDeps } from '@scheduler/engine-import';
import { jobQuery } from './import-queries';
import type { JobFind, JobStore } from './import-queries';

interface Row {
  readonly path: string;
  readonly status: string;
  readonly expiresAt: string | null;
  readonly fileRef: string | null;
  readonly updatedAt: string;
}
const path = (n: string) => `orgs/o1/units/u1/imports/${n}`;

/** Firestore's semantics: equality on status, a range on one field, nulls never match, limit last. */
class FakeStore implements JobStore {
  readonly asked: JobFind[] = [];
  constructor(readonly rows: readonly Row[]) {}
  find(q: JobFind): Promise<readonly string[]> {
    this.asked.push(q);
    const hit = this.rows
      .filter((r) => r.status === q.status)
      .filter((r) => {
        const v = r[q.field];
        return v !== null && (q.op === '<' ? v < q.value : v > q.value);
      })
      .sort((a, b) => a.path.localeCompare(b.path));
    return Promise.resolve(hit.slice(0, q.limit).map((r) => r.path));
  }
}
const finished = (i: number): Row => ({
  path: path(`a${String(i).padStart(4, '0')}`),
  status: 'committed',
  expiresAt: null,
  fileRef: null,
  updatedAt: '2027-01-01T00:00:00.000Z',
});
const NOW = '2027-03-01T00:00:00.000Z';

it('[R-IMP-019] an abandoned job is still found behind more than 200 finished jobs', async () => {
  const waiting: Row = {
    ...finished(0),
    path: path('zzz'),
    status: 'review',
    expiresAt: '2027-02-01T00:00:00.000Z',
    fileRef: 'orgs/o1/imports/u1/f',
  };
  const rows = [...Array.from({ length: 250 }, (_, i) => finished(i)), waiting];
  const store = new FakeStore(rows);
  const found = await jobQuery(store).expired(NOW, 200);
  expect(found).toEqual([{ orgId: 'o1', unitId: 'u1', importId: 'zzz' }]);
  expect(store.asked.every((q) => q.status === 'staging' || q.status === 'review')).toBe(true);
});
it('[R-IMP-019] left-over files and stuck commits are found the same way, each by its own status', async () => {
  const left: Row = {
    ...finished(1),
    path: path('left'),
    status: 'failed',
    fileRef: 'orgs/o1/imports/u1/x',
  };
  const stuck: Row = {
    ...finished(2),
    path: path('stuck'),
    status: 'committing',
    updatedAt: '2027-02-01T00:00:00.000Z',
  };
  const fresh: Row = { ...stuck, path: path('fresh'), updatedAt: '2027-03-01T00:00:00.000Z' };
  const rows = [...Array.from({ length: 250 }, (_, i) => finished(i)), left, stuck, fresh];
  const q = jobQuery(new FakeStore(rows));
  expect((await q.filesLeft(200)).map((r) => r.importId)).toEqual(['left']);
  expect((await q.stuck('2027-02-15T00:00:00.000Z', 200)).map((r) => r.importId)).toEqual([
    'stuck',
  ]);
});
it('[R-IMP-019] a limit is shared across statuses and a path that is not a job is ignored', async () => {
  const mk = (status: string, n: string): Row => ({
    ...finished(0),
    path: path(n),
    status,
    expiresAt: '2027-01-01T00:00:00.000Z',
  });
  const store = new FakeStore([
    mk('staging', 's1'),
    mk('staging', 's2'),
    mk('review', 'r1'),
    { ...mk('review', 'r2'), path: 'orgs/o1/zother/r2' },
  ]);
  const q = jobQuery(store);
  expect((await q.expired(NOW, 3)).map((r) => r.importId)).toEqual(['s1', 's2', 'r1']);
  expect(await q.expired(NOW, 2)).toHaveLength(2);
  expect(store.asked.at(-1)?.status).toBe('staging');
  expect(await q.expired(NOW, 4)).toHaveLength(3);
});
it('[R-IMP-019] the sweep over finished jobs only finds nothing to do', async () => {
  const store = new FakeStore([finished(1), finished(2)]);
  const deps = {} as ImportDeps;
  const res = await sweepImports(deps, jobQuery(store), {
    nowIso: NOW,
    limit: 200,
    stuckAfterIso: NOW,
  });
  expect(res).toEqual({
    abandoned: 0,
    held: 0,
    unreadable: 0,
    filesDeleted: 0,
    resumed: 0,
    failed: 0,
  });
});
