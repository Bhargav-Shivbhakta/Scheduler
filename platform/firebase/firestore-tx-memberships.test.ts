import type { Firestore, Transaction } from 'firebase-admin/firestore';
import { expect, it } from 'vitest';
import { FirestoreDocTx } from './firestore-tx';

const m = (orgId: string, personId: string, extra: object = {}) => ({
  orgId,
  personId,
  roles: ['worker'],
  active: true,
  ...extra,
});
const docs: Record<string, object> = {
  'orgs/o1/units/u1': { name: 'U1' },
  'orgs/o1/units/u1/memberships/p1': m('o1', 'p1'),
  // a membership whose unit document does not exist, another person, another organization
  'orgs/o1/units/u3/memberships/p1': m('o1', 'p1', { n: 3 }),
  'orgs/o1/units/u1/memberships/p2': m('o1', 'p2'),
  'orgs/o2/units/u1/memberships/p1': m('o2', 'p1'),
  // fields that claim p1 and o1, stored at someone else's path or under another organization
  'orgs/o1/units/u1/memberships/p3': m('o1', 'p1'),
  'orgs/o2/units/u2/memberships/p1': m('o1', 'p1'),
};

/** A collection-group query on `memberships` with equality filters, as the adapter builds it. */
function fake() {
  const read: string[] = [];
  const group = (name: string) => {
    const q = {
      name,
      filters: {} as Record<string, unknown>,
      where: (f: string, _op: string, v: unknown) => {
        q.filters[f] = v;
        return q;
      },
    };
    return q;
  };
  const tx = {
    get: (q: { name: string; filters: Record<string, unknown> }) => {
      const hits = Object.entries(docs).filter(
        ([p, d]) =>
          p.split('/').at(-2) === q.name &&
          Object.entries(q.filters).every(([f, v]) => (d as Record<string, unknown>)[f] === v),
      );
      for (const [p] of hits) read.push(p);
      return Promise.resolve({
        docs: hits.map(([p, d]) => ({
          data: () => d,
          ref: { path: p, parent: { parent: { id: p.split('/')[3] } } },
        })),
      });
    },
  };
  const db = { collectionGroup: group };
  return { db: db as unknown as Firestore, tx: tx as unknown as Transaction, read };
}

it('[R-HRS-051] finds a person memberships by orgId and personId, ignoring documents at other paths', async () => {
  const { db, tx, read } = fake();
  const t = new FirestoreDocTx(db, tx);
  const found = await t.listMemberships('o1', 'p1');
  expect(found.map((x) => x.unitId).sort()).toEqual(['u1', 'u3']);
  expect(found.find((x) => x.unitId === 'u3')?.data).toMatchObject({ n: 3 });
  // the query reads only documents that claim this person; two sit at other paths and are ignored
  expect(read.sort()).toEqual([
    'orgs/o1/units/u1/memberships/p1',
    'orgs/o1/units/u1/memberships/p3',
    'orgs/o1/units/u3/memberships/p1',
    'orgs/o2/units/u2/memberships/p1',
  ]);
  expect(await t.listMemberships('o2', 'p1')).toHaveLength(1);
  expect(await t.listMemberships('o1', 'nobody')).toEqual([]);
});
