import type { Firestore, Transaction } from 'firebase-admin/firestore';
import { describe, expect, it } from 'vitest';
import { FirestoreDocTx } from './firestore-tx';

const docs: Record<string, object> = {
  'orgs/o1/units/u1': { name: 'U1' },
  'orgs/o1/units/u2': { name: 'U2' },
  'orgs/o1/units/u1/memberships/p1': { roles: ['worker'], active: true },
};

function fake() {
  const writes: string[] = [];
  const tx = {
    get: (target: { path: string }) => {
      const depth = target.path.split('/').length + 1;
      const hits = Object.entries(docs).filter(
        ([p]) => p.startsWith(`${target.path}/`) && p.split('/').length === depth,
      );
      return Promise.resolve({
        docs: hits.map(([p, d]) => ({ id: p.split('/').pop(), data: () => d })),
      });
    },
    set: (r: { path: string }) => writes.push(r.path),
  };
  const db = {
    doc: (path: string) => ({ path }),
    collection: (path: string) => ({ path }),
  };
  return { db: db as unknown as Firestore, tx: tx as unknown as Transaction, writes };
}

describe('FirestoreDocTx.list', () => {
  it('lists the documents directly in a collection with their IDs, not deeper ones', async () => {
    const { db, tx, writes } = fake();
    const t = new FirestoreDocTx(db, tx);
    t.set('orgs/o1/units/u1/memberships/p9', { roles: [] });
    expect(await t.list('orgs/o1/units')).toEqual([
      { id: 'u1', data: { name: 'U1' } },
      { id: 'u2', data: { name: 'U2' } },
    ]);
    expect(await t.list('orgs/o1/units/u1/memberships')).toEqual([
      { id: 'p1', data: { roles: ['worker'], active: true } },
    ]);
    expect(writes).toEqual([]);
  });

  it('refuses a path with a leading, trailing or doubled slash', async () => {
    const { db, tx } = fake();
    const t = new FirestoreDocTx(db, tx);
    for (const p of ['/orgs/o1/units', 'orgs/o1/units/', 'orgs//units'])
      await expect(t.list(p)).rejects.toThrow(/INVALID_PATH/);
  });
});
