import { expect, it } from 'vitest';
import { deleteExpiredExports } from './index';
import type { ExportStore } from './index';
import { NOW, codeOf, makeWorld } from './testing.fakes';
import { FakeBucket } from './testing.bucket.fakes';

it('[R-RPT-007] deletes exports after 24 hours, writes a destruction record, and retries a failure', async () => {
  const w = makeWorld();
  const bucket = new FakeBucket();
  const runtime = {
    transact: <T>(
      fn: Parameters<typeof w.run>[0] extends never ? never : (s: never) => Promise<T>,
    ) => w.run(fn as never) as Promise<T>,
  };
  const files = [
    ['exports/o1/u1/old1.csv', NOW - 25 * 3_600_000],
    ['exports/o1/u1/old2.csv', NOW - 30 * 3_600_000],
    ['exports/o1/u1/new.csv', NOW - 23 * 3_600_000],
    ['elsewhere/x.csv', NOW - 99 * 3_600_000],
  ] as const;
  for (const [n, t] of files) bucket.objects.set(n, { text: 'x', createdAt: t });
  bucket.failRemove.add('exports/o1/u1/old1.csv');
  const now = () => new Date(NOW);
  expect(await deleteExpiredExports(bucket, runtime, now)).toEqual({ deleted: 1, failed: 1 });
  expect([...bucket.objects.keys()].sort()).toEqual([
    'elsewhere/x.csv',
    'exports/o1/u1/new.csv',
    'exports/o1/u1/old1.csv',
  ]);
  bucket.failRemove.clear();
  expect(await deleteExpiredExports(bucket, runtime, now)).toEqual({ deleted: 1, failed: 0 });
  expect([...bucket.objects.keys()].sort()).toEqual(['elsewhere/x.csv', 'exports/o1/u1/new.csv']);
  const records = w.audit().filter((e) => e['action'] === 'report.exportDeleted');
  expect(records.map((e) => e['target'])).toEqual(['orgs/o1/units/u1', 'orgs/o1/units/u1']);
  expect(w.store.paths('orgs/o1/audit/').filter((p) => p.endsWith('csvdel_old1'))).toHaveLength(1);
  expect(await codeOf(deleteExpiredExports({} as ExportStore, runtime, now))).toBe('INVALID_INPUT');
});

it('[R-RPT-007] pages through every export, not just the first hundred, and writes one destruction record each', async () => {
  const w = makeWorld();
  const bucket = new FakeBucket();
  const runtime = {
    transact: <T>(fn: (s: never) => Promise<T>) => w.run(fn as never) as Promise<T>,
  };
  const id = (n: number) => `x${String(n).padStart(4, '0')}`;
  for (let n = 0; n < 250; n += 1) {
    const old = n % 5 !== 0;
    bucket.objects.set(`exports/o1/u1/${id(n)}.csv`, {
      text: 'x',
      createdAt: NOW - (old ? 26 : 2) * 3_600_000,
    });
  }
  const result = await deleteExpiredExports(bucket, runtime, () => new Date(NOW));
  expect(result).toEqual({ deleted: 200, failed: 0 });
  expect(bucket.pageSizes).toEqual([100, 100, 50]);
  expect(bucket.objects.size).toBe(50);
  expect(w.audit().filter((e) => e['action'] === 'report.exportDeleted')).toHaveLength(200);
  expect(await deleteExpiredExports(bucket, runtime, () => new Date(NOW))).toEqual({
    deleted: 0,
    failed: 0,
  });
});
