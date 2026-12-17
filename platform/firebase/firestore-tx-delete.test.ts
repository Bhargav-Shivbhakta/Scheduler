import type { Firestore, Transaction } from 'firebase-admin/firestore';
import { describe, expect, it } from 'vitest';
import { FirestoreDocTx, isContention, runInTransaction } from './firestore-tx';

const clean = (p: string) => p.split('/').filter(Boolean).join('/');

function fake(count = 2) {
  const log: string[] = [];
  const tx = {
    get: (t: { path: string; max?: number }) =>
      Promise.resolve({
        docs: Array.from({ length: Math.min(count, t.max ?? count) }, (_, i) => ({
          id: `d${i}`,
          data: () => ({ n: i }),
        })),
      }),
    set: (r: { path: string }) => log.push(`set ${r.path}`),
    delete: (r: { path: string }) => log.push(`delete ${r.path}`),
  };
  const options: unknown[] = [];
  const db = {
    doc: (path: string) => ({ path: clean(path) }),
    collection: (path: string) => ({ limit: (max: number) => ({ path, max }) }),
    runTransaction: <T>(fn: (t: Transaction) => Promise<T>, opts?: unknown) => {
      options.push(opts);
      return fn(tx as unknown as Transaction);
    },
  };
  return { db: db as unknown as Firestore, tx: tx as unknown as Transaction, log, options };
}

describe('FirestoreDocTx.delete', () => {
  it('buffers deletes and applies them after the sets at flush', () => {
    const { db, tx, log } = fake();
    const t = new FirestoreDocTx(db, tx);
    t.delete('orgs/o1/units/u1/events/e1/slots/s3');
    t.set('orgs/o1/units/u1/events/e1/slots/s1', { n: 1 });
    expect(log).toEqual([]);
    t.flush();
    expect(log).toEqual([
      'set orgs/o1/units/u1/events/e1/slots/s1',
      'delete orgs/o1/units/u1/events/e1/slots/s3',
    ]);
    t.flush();
    expect(log).toHaveLength(2);
  });

  it('refuses odd slashes and the audit-only paths, like set', () => {
    const t = new FirestoreDocTx(
      ...(Object.values(fake()).slice(0, 2) as [Firestore, Transaction]),
    );
    expect(() => t.delete('/orgs/o1/x')).toThrow(/INVALID_PATH/);
    expect(() => t.delete('orgs/o1/x/')).toThrow(/INVALID_PATH/);
    expect(() => t.delete('orgs//x')).toThrow(/INVALID_PATH/);
    expect(() => t.delete('orgs/o1/audit/a1')).toThrow(/PERMISSION_DENIED/);
    expect(() => t.delete('orgs/o1/domainEvents/e1')).toThrow(/PERMISSION_DENIED/);
    expect(() => t.delete('orgs/o1/consumerMarks/c1')).toThrow(/PERMISSION_DENIED/);
  });

  it('refuses a path that is already set or deleted in the same transaction', () => {
    const { db, tx } = fake();
    const t = new FirestoreDocTx(db, tx);
    t.set('orgs/o1/a/1', {});
    expect(() => t.delete('orgs/o1/a/1')).toThrow(/DOUBLE_WRITE/);
    t.delete('orgs/o1/a/2');
    expect(() => t.delete('orgs/o1/a/2')).toThrow(/DOUBLE_WRITE/);
    expect(() => t.set('orgs/o1/a/2', {})).toThrow(/DOUBLE_WRITE/);
  });
});

describe('FirestoreDocTx.listAll', () => {
  it('returns every document of a small collection', async () => {
    const { db, tx } = fake(3);
    expect(await new FirestoreDocTx(db, tx).listAll('orgs/o1/c')).toHaveLength(3);
  });

  it('throws instead of cutting a collection of more than 500 short', async () => {
    const { db, tx } = fake(600);
    await expect(new FirestoreDocTx(db, tx).listAll('orgs/o1/c')).rejects.toThrow(
      /TOO_MANY_DOCUMENTS/,
    );
  });
});

describe('runInTransaction options and isContention', () => {
  it('passes maxAttempts to Firestore only when asked', async () => {
    const { db, options } = fake();
    await runInTransaction(db, () => Promise.resolve(1));
    await runInTransaction(db, () => Promise.resolve(1), { maxAttempts: 1 });
    expect(options).toEqual([undefined, { maxAttempts: 1 }]);
  });

  it('recognises an aborted transaction and nothing else', () => {
    expect(isContention({ code: 10 })).toBe(true);
    expect(isContention({ code: 'aborted' })).toBe(true);
    for (const other of [{ code: 5 }, new Error('x'), null, undefined, 'aborted'])
      expect(isContention(other)).toBe(false);
  });
});

describe('FirestoreDocTx set and create on one path', () => {
  const path = 'orgs/o1/units/u1/events/e1/slots/s1';
  it('refuses a create after a set, a set after a create, and a delete after a create', () => {
    const { db, tx } = fake();
    const a = new FirestoreDocTx(db, tx);
    a.set(path, { n: 1 });
    expect(() => a.create(path, { n: 2 })).toThrow('DOUBLE_WRITE');
    const b = new FirestoreDocTx(db, tx);
    b.create(path, { n: 1 });
    expect(() => b.set(path, { n: 2 })).toThrow('DOUBLE_WRITE');
    expect(() => b.delete(path)).toThrow('DOUBLE_WRITE');
    const c = new FirestoreDocTx(db, tx);
    c.delete(path);
    expect(() => c.create(path, { n: 2 })).toThrow('DOUBLE_WRITE');
  });
});
