import type { Firestore, Transaction } from 'firebase-admin/firestore';
import { describe, expect, it } from 'vitest';
import { FirestoreDocTx, fromFirestore, runInTransaction } from './firestore-tx';

type Target = { path: string; kind?: string; field?: string; value?: string };
type Docs = Record<string, object>;

const makeRef = (raw: string) => {
  const path = raw.split('/').filter(Boolean).join('/');
  return {
    path,
    id: path.split('/').pop(),
    collection: (name: string) => ({ doc: (id: string) => makeRef(`${path}/${name}/${id}`) }),
    parent: { parent: { id: path.split('/')[3] } },
  };
};

function runQuery(docs: Docs, target: Target) {
  const depth = target.path.split('/').length + 1;
  const hit = Object.entries(docs).find(
    ([p, d]) =>
      p.startsWith(`${target.path}/`) &&
      p.split('/').length === depth &&
      (d as Record<string, unknown>)[target.field as string] === target.value,
  );
  return { docs: hit ? [{ id: hit[0].split('/').pop(), data: () => hit[1] }] : [] };
}

function listUnits(docs: Docs, target: Target) {
  const org = target.path.split('/')[1] as string;
  const re = new RegExp(`^orgs/${org}/units/[^/]+$`);
  const list = Object.keys(docs).filter((p) => re.test(p));
  return { empty: list.length === 0, docs: list.map((p) => ({ ref: makeRef(p) })) };
}

/** Minimal Firestore fake: documents by path; the transaction records writes. */
function fake(docs: Docs) {
  const writes: [string, object][] = [];
  const tx = {
    get: (t: Target) => {
      if (t.kind === 'units') return Promise.resolve(listUnits(docs, t));
      if (t.kind === 'query') return Promise.resolve(runQuery(docs, t));
      return Promise.resolve({ exists: docs[t.path] !== undefined, data: () => docs[t.path] });
    },
    getAll: (...refs: { path: string }[]) =>
      Promise.resolve(
        refs.map((r) => ({ exists: docs[r.path] !== undefined, data: () => docs[r.path], ref: r })),
      ),
    set: (r: { path: string }, data: object) => writes.push([r.path, data]),
    create: (r: { path: string }, data: object) => writes.push([`create ${r.path}`, data]),
  };
  const db = {
    doc: makeRef,
    collection: (path: string) => ({
      select: () => ({ path, kind: 'units' }),
      where: (field: string, _op: string, value: string) => ({
        limit: () => ({ path, field, value, kind: 'query' }),
      }),
    }),
    runTransaction: <T>(fn: (t: Transaction) => Promise<T>) => fn(tx as unknown as Transaction),
  };
  return { db: db as unknown as Firestore, tx: tx as unknown as Transaction, writes };
}

const docs = {
  'orgs/o1/people/p1': { emailLower: 'a@a.test' },
  'orgs/o1/units/u1': { name: 'U1' },
  'orgs/o1/units/u2': { name: 'U2' },
  'orgs/o1/units/u1/memberships/p1': { roles: ['worker'], active: true },
};

describe('FirestoreDocTx', () => {
  it('reads documents and finds one by field', async () => {
    const { db, tx } = fake(docs);
    const t = new FirestoreDocTx(db, tx);
    expect(await t.get('orgs/o1/people/p1')).toEqual({ emailLower: 'a@a.test' });
    expect(await t.get('orgs/o1/people/zz')).toBeUndefined();
    expect(await t.findOne('orgs/o1/people', 'emailLower', 'a@a.test')).toEqual({
      id: 'p1',
      data: { emailLower: 'a@a.test' },
    });
    expect(await t.findOne('orgs/o1/people', 'emailLower', 'none')).toBeUndefined();
  });

  it('lists a person memberships across the units of one organization only', async () => {
    const { db, tx } = fake(docs);
    const t = new FirestoreDocTx(db, tx);
    expect(await t.listMemberships('o1', 'p1')).toEqual([
      { unitId: 'u1', data: { roles: ['worker'], active: true } },
    ]);
    expect(await t.listMemberships('o2', 'p1')).toEqual([]);
  });

  it('buffers writes until flush and runInTransaction flushes after the reads', async () => {
    const { db, tx, writes } = fake(docs);
    const t = new FirestoreDocTx(db, tx);
    t.set('orgs/o1/a', { x: 1 });
    expect(writes).toEqual([]);
    t.flush();
    expect(writes).toEqual([['orgs/o1/a', { x: 1 }]]);
    const f = fake(docs);
    const out = await runInTransaction(f.db, async (d) => {
      d.set('orgs/o1/b', { y: 2 });
      await d.get('orgs/o1/people/p1');
      return 'done';
    });
    expect(out).toBe('done');
    expect(f.writes).toEqual([['orgs/o1/b', { y: 2 }]]);
  });
});

describe('FirestoreDocTx.set: refused paths', () => {
  it.each([
    'orgs/o1/audit/a1',
    'orgs/o1/domainEvents/e1',
    'orgs/o1/consumerMarks/c/events/e1',
    'orgs/o1/consumerMarks/c',
    'orgs/o1/audit/a1/x/y',
  ])('[R-SEC-049] refuses to set %s and buffers nothing', (path) => {
    const { db, tx, writes } = fake(docs);
    const t = new FirestoreDocTx(db, tx);
    expect(() => t.set(path, { a: 1 })).toThrow(/audit engine/);
    t.flush();
    expect(writes).toEqual([]);
  });

  it.each([
    '/orgs/o/audit/x',
    '/orgs/o/domainEvents/e',
    'orgs/o/audit/x/',
    'orgs//o/audit/x',
    'orgs/o//audit/x',
    '/orgs/o1/people/p1',
    'orgs/o1/people/p1/',
  ])('[R-SEC-049] refuses the oddly written path %s and buffers nothing', (path) => {
    const { db, tx, writes } = fake(docs);
    const t = new FirestoreDocTx(db, tx);
    expect(() => t.set(path, { a: 1 })).toThrow(/INVALID_PATH/);
    t.flush();
    expect(writes).toEqual([]);
  });
});

describe('FirestoreDocTx.set: normalized paths', () => {
  it('[R-SEC-049] tests the path the SDK would use, not only the text it was given', () => {
    const { db, tx } = fake(docs);
    const odd = { ...db, doc: () => ({ path: 'orgs/o1/audit/x' }) } as unknown as typeof db;
    const t = new FirestoreDocTx(odd, tx);
    expect(() => t.set('orgs/o1/aliased/x', { a: 1 })).toThrow(/audit engine/);
  });

  it('[R-SEC-049] still sets every other path, including look-alikes', () => {
    const { db, tx, writes } = fake(docs);
    const t = new FirestoreDocTx(db, tx);
    for (const p of [
      'orgs/o1/people/p1',
      'orgs/o1/units/u1/audit/x',
      'orgs/o1/auditLog/a1',
      'audit/a1',
    ])
      t.set(p, { a: 1 });
    t.flush();
    expect(writes).toHaveLength(4);
  });
});

describe('FirestoreDocTx.create', () => {
  it('[R-SEC-046] buffers a create until flush and refuses a second create of the same path', () => {
    const { db, tx, writes } = fake(docs);
    const t = new FirestoreDocTx(db, tx);
    t.create('orgs/o1/audit/a1', { x: 1 });
    expect(writes).toEqual([]);
    expect(() => t.create('orgs/o1/audit/a1', { x: 2 })).toThrow(/ALREADY_EXISTS/);
    t.create('orgs/o1/audit/a2', { x: 3 });
    t.flush();
    expect(writes).toEqual([
      ['create orgs/o1/audit/a1', { x: 1 }],
      ['create orgs/o1/audit/a2', { x: 3 }],
    ]);
    t.flush();
    expect(writes).toHaveLength(2);
  });
});

describe('fromFirestore', () => {
  it('turns Timestamps into Dates and leaves other values alone', () => {
    const at = new Date('2026-01-05T10:00:00Z');
    const out = fromFirestore<{ a: Date; b: string; c: null }>({
      a: { toDate: () => at },
      b: 'x',
      c: null,
    });
    expect(out).toEqual({ a: at, b: 'x', c: null });
  });
});
