import type { Firestore, Transaction } from 'firebase-admin/firestore';
import { describe, expect, it } from 'vitest';
import { runSnapshot } from './snapshot';

describe('runSnapshot', () => {
  it('runs in a read-only transaction and hands out reads only', async () => {
    const seen: unknown[] = [];
    const tx = {
      get: (t: { path: string }) =>
        Promise.resolve(
          'max' in t || !('exists' in t)
            ? { docs: [{ id: 'a', data: () => ({ n: 1 }) }], exists: true, data: () => ({ n: 2 }) }
            : {},
        ),
    };
    const db = {
      doc: (path: string) => ({ path }),
      collection: (path: string) => ({ limit: (max: number) => ({ path, max }) }),
      runTransaction: <T>(fn: (t: Transaction) => Promise<T>, opts: unknown) => {
        seen.push(opts);
        return fn(tx as unknown as Transaction);
      },
    } as unknown as Firestore;
    const out = await runSnapshot(db, async (r) => ({
      doc: await r.get('orgs/o1'),
      rows: await r.listAll('orgs/o1/things'),
      keys: Object.keys(r).sort(),
    }));
    expect(seen).toEqual([{ readOnly: true }]);
    expect(out.keys).toEqual(['get', 'listAll', 'now']);
    expect(out.doc).toEqual({ n: 2 });
    expect(out.rows).toEqual([{ id: 'a', data: { n: 1 } }]);
  });
});
