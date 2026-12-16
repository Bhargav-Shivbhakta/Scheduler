import { initializeApp, deleteApp, type App } from 'firebase-admin/app';
import { getFirestore, type Firestore } from 'firebase-admin/firestore';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { runInTransaction } from '../firestore-tx';

// Runs against the Firestore emulator (`pnpm test:rules` sets FIRESTORE_EMULATOR_HOST). The
// admin SDK bypasses security rules, so this proves the adapter's create-only behaviour itself.
let app: App;
let db: Firestore;

beforeAll(() => {
  app = initializeApp({ projectId: 'demo-scheduler' }, 'create-only-test');
  db = getFirestore(app);
});

afterAll(async () => {
  await deleteApp(app);
});

const path = (id: string) => `orgs/o1/audit/${id}-${Date.now()}`;

describe('FirestoreDocTx.create (emulator)', () => {
  it('[R-SEC-046] writes a new document and refuses to overwrite it in a later transaction', async () => {
    const p = path('first');
    await runInTransaction(db, async (tx) => tx.create(p, { action: 'a.b', n: 1 }));
    expect((await db.doc(p).get()).data()).toEqual({ action: 'a.b', n: 1 });
    await expect(runInTransaction(db, async (tx) => tx.create(p, { n: 2 }))).rejects.toThrow();
    expect((await db.doc(p).get()).data()).toEqual({ action: 'a.b', n: 1 });
  });

  it('[R-SEC-046] refuses two creates of one path inside one transaction and writes nothing', async () => {
    const p = path('twice');
    await expect(
      runInTransaction(db, async (tx) => {
        tx.create(p, { n: 1 });
        tx.create(p, { n: 2 });
      }),
    ).rejects.toThrow(/ALREADY_EXISTS/);
    expect((await db.doc(p).get()).exists).toBe(false);
  });

  it('rolls the create back when the function fails after it', async () => {
    const p = path('rollback');
    await expect(
      runInTransaction(db, async (tx) => {
        tx.create(p, { n: 1 });
        throw new Error('boom');
      }),
    ).rejects.toThrow('boom');
    expect((await db.doc(p).get()).exists).toBe(false);
  });
});
