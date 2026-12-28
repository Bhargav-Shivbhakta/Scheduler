import type { Firestore } from 'firebase-admin/firestore';
import { describe, expect, it } from 'vitest';
import { runSnapshot } from './snapshot';

/** A database with no `runTransaction`: any transaction use would throw. */
function fakeDb(count = 1) {
  const reads: string[] = [];
  const docs = Array.from({ length: count }, (_, i) => ({ id: `d${i}`, data: () => ({ n: i }) }));
  const db = {
    doc: (path: string) => ({
      get: () =>
        Promise.resolve(reads.push(path) && { exists: path !== 'gone', data: () => ({ n: 2 }) }),
    }),
    collection: (path: string) => ({
      limit: (max: number) => ({
        get: () => Promise.resolve(reads.push(`${path}#${max}`) && { docs }),
      }),
    }),
  };
  return { db: db as unknown as Firestore, reads };
}

describe('runSnapshot', () => {
  it('reads outside any transaction and hands out reads only', async () => {
    const { db, reads } = fakeDb();
    const out = await runSnapshot(db, async (r) => ({
      doc: await r.get('orgs/o1'),
      missing: await r.get('gone'),
      rows: await r.listAll('orgs/o1/things'),
      keys: Object.keys(r).sort(),
    }));
    expect(out.keys).toEqual(['get', 'listAll', 'now']);
    expect(out.doc).toEqual({ n: 2 });
    expect(out.missing).toBeUndefined();
    expect(out.rows).toEqual([{ id: 'd0', data: { n: 0 } }]);
    expect(reads).toEqual(['orgs/o1', 'gone', 'orgs/o1/things#501']);
  });

  it('refuses a collection of more than 500 documents instead of cutting it short', async () => {
    const { db } = fakeDb(501);
    await expect(runSnapshot(db, (r) => r.listAll('c'))).rejects.toThrow('TOO_MANY_DOCUMENTS');
  });

  it('now() is the server clock', async () => {
    const { db } = fakeDb();
    const t = await runSnapshot(db, (r) => Promise.resolve(r.now().getTime()));
    expect(Math.abs(t - Date.now())).toBeLessThan(5000);
  });
});
