import { initializeApp, deleteApp, type App } from 'firebase-admin/app';
import { getFirestore, type Firestore } from 'firebase-admin/firestore';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { runInTransaction } from '../firestore-tx';

// Runs against the Firestore emulator (`pnpm test:rules`); the admin SDK bypasses rules, so this
// proves the adapter's own buffered delete and bounded list.
let app: App;
let db: Firestore;
const base = `orgs/o1/deltest/run${Date.now()}`;

beforeAll(() => {
  app = initializeApp({ projectId: 'demo-scheduler' }, 'delete-test');
  db = getFirestore(app);
});

afterAll(async () => {
  await deleteApp(app);
});

describe('FirestoreDocTx.delete and listAll (emulator)', () => {
  it('deletes a document, lists a collection and rolls the delete back on failure', async () => {
    await db.doc(`${base}/c/a`).set({ n: 1 });
    await db.doc(`${base}/c/b`).set({ n: 2 });
    const listed = await runInTransaction(db, (tx) => tx.listAll<{ n: number }>(`${base}/c`));
    expect(listed.map((d) => d.id).sort()).toEqual(['a', 'b']);
    await expect(
      runInTransaction(db, async (tx) => {
        tx.delete(`${base}/c/a`);
        throw new Error('boom');
      }),
    ).rejects.toThrow('boom');
    expect((await db.doc(`${base}/c/a`).get()).exists).toBe(true);
    await runInTransaction(db, async (tx) => {
      await tx.get(`${base}/c/a`);
      tx.delete(`${base}/c/a`);
      tx.set(`${base}/c/b`, { n: 3 });
    });
    expect((await db.doc(`${base}/c/a`).get()).exists).toBe(false);
    expect((await db.doc(`${base}/c/b`).get()).data()).toEqual({ n: 3 });
  });
});
