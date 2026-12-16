import type { Firestore, Transaction } from 'firebase-admin/firestore';
import { expect, it } from 'vitest';
import { FirestoreDocTx } from './firestore-tx';

const worker = { roles: ['worker'], active: true };
const docs: Record<string, object> = {
  'orgs/o1/units/u1': { name: 'U1' },
  'orgs/o1/units/u1/memberships/p1': worker,
  // a membership whose unit document does not exist, another person, a longer organization ID
  'orgs/o1/units/u3/memberships/p1': { ...worker, n: 3 },
  'orgs/o1/units/u1/memberships/p2': worker,
  'orgs/o10/units/u1/memberships/p1': worker,
};

/** A collection-group query on document IDs, as the adapter builds it. */
function fake() {
  const group = (name: string) => {
    const q: Record<string, unknown> = { name };
    q['where'] = (_field: unknown, op: string, value: string) => {
      q[op === '>=' ? 'low' : 'high'] = value;
      return q;
    };
    return q;
  };
  const tx = {
    get: (q: { low: string; high: string; name: string }) =>
      Promise.resolve({
        docs: Object.keys(docs)
          .filter((p) => p.split('/').at(-2) === q.name && p >= q.low && p <= q.high)
          .map((p) => ({
            id: p.split('/').pop(),
            data: () => docs[p],
            ref: { path: p, parent: { parent: { id: p.split('/')[3] } } },
          })),
      }),
  };
  const db = { collectionGroup: group };
  return { db: db as unknown as Firestore, tx: tx as unknown as Transaction };
}

it('[R-HRS-051] lists a person memberships across one organization, even without unit documents', async () => {
  const { db, tx } = fake();
  const t = new FirestoreDocTx(db, tx);
  const found = await t.listMemberships('o1', 'p1');
  expect(found.map((m) => m.unitId).sort()).toEqual(['u1', 'u3']);
  expect(found.find((m) => m.unitId === 'u3')?.data).toMatchObject({ n: 3 });
  expect(await t.listMemberships('o2', 'p1')).toEqual([]);
  expect(await t.listMemberships('o10', 'p1')).toHaveLength(1);
});
