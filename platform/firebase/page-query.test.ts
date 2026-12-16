import type { Firestore, Transaction } from 'firebase-admin/firestore';
import { describe, expect, it } from 'vitest';
import { FirestoreDocTx } from './firestore-tx';
import { pageQuery } from './page-query';

/** A recording query builder: every call is logged so the test can see the query's shape. */
function recorder() {
  const calls: string[] = [];
  const q = {
    where: (f: string, op: string, v: string) => (calls.push(`where ${f} ${op} ${v}`), q),
    orderBy: (f: string) => (calls.push(`orderBy ${f}`), q),
    startAfter: (v: string) => (calls.push(`startAfter ${v}`), q),
    limit: (n: number) => (calls.push(`limit ${n}`), q),
  };
  const db = { collection: () => q } as unknown as Firestore;
  return { db, calls };
}

describe('pageQuery', () => {
  it('orders by document ID, filters, continues after an ID and always limits', () => {
    const { db, calls } = recorder();
    pageQuery(db, 'orgs/o1/units/u1/drops', {
      where: { field: 'termId', equals: 't1' },
      afterId: 'd9',
      limit: 50,
    });
    expect(calls).toEqual(['where termId == t1', 'orderBy __name__', 'startAfter d9', 'limit 50']);
  });

  it('refuses a missing, zero, fractional or oversized limit', () => {
    const { db } = recorder();
    for (const limit of [undefined, 0, 1.5, 501, Number.NaN])
      expect(() => pageQuery(db, 'c', { limit: limit as number })).toThrow('INVALID_LIMIT');
  });

  it('FirestoreDocTx.listPage returns ids and data', async () => {
    const { db } = recorder();
    const tx = {
      get: () => Promise.resolve({ docs: [{ id: 'a', data: () => ({ n: 1 }) }] }),
    } as unknown as Transaction;
    expect(await new FirestoreDocTx(db, tx).listPage('c', { limit: 5 })).toEqual([
      { id: 'a', data: { n: 1 } },
    ]);
  });
});
