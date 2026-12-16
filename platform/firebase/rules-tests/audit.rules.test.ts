import {
  assertFails,
  assertSucceeds,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  orderBy,
  query,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { afterAll, beforeAll, describe, it } from 'vitest';
import { claims, startEnv } from './rules-env';

let env: RulesTestEnvironment;

beforeAll(async () => {
  env = await startEnv('demo-audit');
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    for (const o of ['o1', 'o2']) {
      const base = { actorId: 'p2', action: 'slot.claimed', at: '2026-01-05T10:00:00.000Z' };
      await setDoc(doc(db, `orgs/${o}/audit/a1`), {
        ...base,
        target: `orgs/${o}/units/u1/events/e1`,
        unitId: 'u1',
      });
      await setDoc(doc(db, `orgs/${o}/audit/a2`), {
        ...base,
        target: `orgs/${o}/units/u2/events/e2`,
        unitId: 'u2',
      });
      await setDoc(doc(db, `orgs/${o}/audit/a3`), {
        ...base,
        target: `orgs/${o}/people/p1`,
        unitId: null,
      });
      await setDoc(doc(db, `orgs/${o}/domainEvents/ev1`), {
        type: 'slot.claimed',
        payload: {},
        at: base.at,
        processedBy: [],
      });
    }
  });
});

afterAll(async () => {
  await env.cleanup();
});

const as = (
  orgId: string,
  pid: string,
  u?: Record<string, number>,
  oa = false,
  extra: Record<string, unknown> = { mfa: true },
) =>
  env
    .authenticatedContext(`uid-${orgId}-${pid}`, { ...claims(orgId, pid, u, oa), ...extra })
    .firestore();
const unitAdmin = (o = 'o1') => as(o, 'p2', { u1: 1 });
const orgAdmin = (o = 'o1') => as(o, 'p9', {}, true);
const entry = (o: string, id: string) => `orgs/${o}/audit/${id}`;
const forUnit = (db: ReturnType<typeof unitAdmin>, o: string, u: string) =>
  query(collection(db, `orgs/${o}/audit`), where('unitId', '==', u), orderBy('at', 'desc'));

describe('audit log: who reads', () => {
  it('[R-SEC-031] a unit admin reads and lists the entries of their own unit', async () => {
    await assertSucceeds(getDoc(doc(unitAdmin(), entry('o1', 'a1'))));
    await assertSucceeds(getDocs(forUnit(unitAdmin(), 'o1', 'u1')));
  });

  it('[R-SEC-031] a unit admin whose role is only on the membership document reads their unit', async () => {
    await assertSucceeds(getDoc(doc(as('o1', 'p2'), entry('o1', 'a1'))));
  });

  it('[R-SEC-031] a unit admin cannot read another unit, org-level entries or an unfiltered list', async () => {
    const db = unitAdmin();
    await assertFails(getDoc(doc(db, entry('o1', 'a2'))));
    await assertFails(getDoc(doc(db, entry('o1', 'a3'))));
    await assertFails(getDocs(forUnit(db, 'o1', 'u2')));
    await assertFails(getDocs(collection(db, 'orgs/o1/audit')));
  });

  it('[R-SEC-031] the org admin reads every entry and lists the whole log', async () => {
    const db = orgAdmin();
    for (const id of ['a1', 'a2', 'a3']) await assertSucceeds(getDoc(doc(db, entry('o1', id))));
    await assertSucceeds(getDocs(collection(db, 'orgs/o1/audit')));
  });

  it('[R-SEC-031] nobody else reads: worker, host, no second factor, other org, signed out', async () => {
    await assertFails(getDoc(doc(as('o1', 'p1', { u1: 4 }), entry('o1', 'a1'))));
    await assertFails(getDoc(doc(as('o1', 'p1', { u1: 2 }), entry('o1', 'a1'))));
    await assertFails(getDoc(doc(as('o1', 'p2', { u1: 1 }, false, {}), entry('o1', 'a1'))));
    await assertFails(getDoc(doc(as('o1', 'p9', {}, true, {}), entry('o1', 'a1'))));
    await assertFails(getDoc(doc(orgAdmin('o2'), entry('o1', 'a1'))));
    await assertFails(getDoc(doc(unitAdmin('o2'), entry('o1', 'a1'))));
    await assertFails(getDoc(doc(env.unauthenticatedContext().firestore(), entry('o1', 'a1'))));
  });
});

describe('audit log: nobody writes', () => {
  it('[R-SEC-031] no client creates, edits or deletes an entry, not even an admin', async () => {
    for (const db of [unitAdmin(), orgAdmin()]) {
      await assertFails(setDoc(doc(db, entry('o1', 'new')), { unitId: 'u1', action: 'x' }));
      await assertFails(updateDoc(doc(db, entry('o1', 'a1')), { action: 'edited' }));
      await assertFails(setDoc(doc(db, entry('o1', 'a1')), { action: 'replaced' }));
      await assertFails(deleteDoc(doc(db, entry('o1', 'a1'))));
    }
  });
});

describe('domain events: server only', () => {
  it('[R-SEC-031] no client reads or writes a domain event, not even an admin', async () => {
    for (const db of [unitAdmin(), orgAdmin(), as('o1', 'p1', { u1: 4 })]) {
      await assertFails(getDoc(doc(db, 'orgs/o1/domainEvents/ev1')));
      await assertFails(getDocs(collection(db, 'orgs/o1/domainEvents')));
      await assertFails(setDoc(doc(db, 'orgs/o1/domainEvents/new'), { type: 'x.y' }));
      await assertFails(deleteDoc(doc(db, 'orgs/o1/domainEvents/ev1')));
    }
  });
});
