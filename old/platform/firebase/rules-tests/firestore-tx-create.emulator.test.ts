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

describe('FirestoreDocTx.list (emulator)', () => {
  it('lists committed documents of one collection only, and writes stay buffered until commit', async () => {
    const col = `orgs/o1/listcheck-${Date.now()}`;
    await db.doc(`${col}/a`).set({ n: 1 });
    await db.doc(`${col}/b`).set({ n: 2 });
    await db.doc(`${col}/b/sub/x`).set({ n: 3 });
    const seen = await runInTransaction(db, async (tx) => {
      const before = await tx.list<{ n: number }>(col, 10);
      tx.set(`${col}/c`, { n: 4 });
      return before;
    });
    expect(seen.map((d) => [d.id, d.data.n]).sort()).toEqual([
      ['a', 1],
      ['b', 2],
    ]);
    expect((await db.doc(`${col}/c`).get()).data()).toEqual({ n: 4 });
  });
});

describe('FirestoreDocTx.listMemberships (emulator)', () => {
  it('[R-HRS-051] counts a membership whose unit document is missing and never reads another person', async () => {
    const org = `lm${Date.now()}`;
    const member = (orgId: string, personId: string) => ({
      orgId,
      personId,
      roles: ['worker'],
      active: true,
      defaultGradingMinutesPerWeek: 300,
    });
    await db.doc(`orgs/${org}/units/u1`).set({ name: 'has a unit document' });
    await db.doc(`orgs/${org}/units/u1/memberships/p1`).set(member(org, 'p1'));
    await db.doc(`orgs/${org}/units/u2/memberships/p1`).set(member(org, 'p1')); // no unit document
    await db.doc(`orgs/${org}/units/u2/memberships/p2`).set(member(org, 'p2')); // someone else
    await db.doc(`orgs/${org}x/units/u9/memberships/p1`).set(member(`${org}x`, 'p1')); // other org
    await db.doc(`orgs/${org}/units/u2/memberships/p9`).set(member(org, 'p1')); // wrong path
    const { found, readIds } = await runInTransaction(db, async (tx) => {
      const rows = await tx.listMemberships(org, 'p1');
      return { found: rows, readIds: rows.map((r) => r.data.personId) };
    });
    expect(found.map((r) => r.unitId).sort()).toEqual(['u1', 'u2']);
    expect(found[0]?.data).toMatchObject({ defaultGradingMinutesPerWeek: 300 });
    expect(readIds).toEqual(['p1', 'p1']); // only this person's memberships came back
    expect(await runInTransaction(db, (tx) => tx.listMemberships(org, 'nobody'))).toEqual([]);
  });
});
