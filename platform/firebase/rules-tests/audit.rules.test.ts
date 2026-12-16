import { assertFails, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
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
      await setDoc(doc(db, `orgs/${o}/audit/a3`), {
        ...base,
        target: `orgs/${o}/people/p1`,
        unitId: null,
      });
      await setDoc(doc(db, `orgs/${o}/domainEvents/ev1`), {
        type: 'slot.claimed',
        payload: {},
        at: base.at,
      });
      await setDoc(doc(db, `orgs/${o}/consumerMarks/c1/events/ev1`), {
        consumer: 'c1',
        eventId: 'ev1',
        at: base.at,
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
const everyone = () => [
  unitAdmin(),
  as('o1', 'p2'),
  orgAdmin(),
  as('o1', 'p1', { u1: 4 }),
  as('o1', 'p1', { u1: 2 }),
  as('o1', 'p9', {}, true, {}),
  orgAdmin('o2'),
  env.unauthenticatedContext().firestore(),
];

describe('audit log: no client reads it', () => {
  it('[R-SEC-048] the org admin and the unit admin cannot read or list it directly', async () => {
    for (const db of [unitAdmin(), as('o1', 'p2'), orgAdmin()]) {
      await assertFails(getDoc(doc(db, entry('o1', 'a1'))));
      await assertFails(getDoc(doc(db, entry('o1', 'a3'))));
      await assertFails(getDocs(collection(db, 'orgs/o1/audit')));
      const own = query(
        collection(db, 'orgs/o1/audit'),
        where('unitId', '==', 'u1'),
        orderBy('at', 'desc'),
      );
      await assertFails(getDocs(own));
    }
  });

  it('[R-SEC-048] no other caller reads it either: worker, host, no second factor, other org, signed out', async () => {
    for (const db of everyone()) await assertFails(getDoc(doc(db, entry('o1', 'a1'))));
  });
});

describe('audit log: nobody writes', () => {
  it('no client creates, edits or deletes an entry, not even an admin', async () => {
    for (const db of [unitAdmin(), orgAdmin()]) {
      await assertFails(setDoc(doc(db, entry('o1', 'new')), { unitId: 'u1', action: 'x' }));
      await assertFails(updateDoc(doc(db, entry('o1', 'a1')), { action: 'edited' }));
      await assertFails(setDoc(doc(db, entry('o1', 'a1')), { action: 'replaced' }));
      await assertFails(deleteDoc(doc(db, entry('o1', 'a1'))));
    }
  });
});

describe('domain events: server only', () => {
  it('no client reads or writes a domain event, not even an admin', async () => {
    for (const db of [unitAdmin(), orgAdmin(), as('o1', 'p1', { u1: 4 })]) {
      await assertFails(getDoc(doc(db, 'orgs/o1/domainEvents/ev1')));
      await assertFails(getDocs(collection(db, 'orgs/o1/domainEvents')));
      await assertFails(setDoc(doc(db, 'orgs/o1/domainEvents/new'), { type: 'x.y' }));
      await assertFails(deleteDoc(doc(db, 'orgs/o1/domainEvents/ev1')));
    }
  });
});

describe('consumer marks: server only', () => {
  it('[R-SEC-050] no client reads, creates, edits or deletes a mark, not even an admin', async () => {
    for (const db of [unitAdmin(), orgAdmin(), as('o1', 'p1', { u1: 4 })]) {
      await assertFails(getDoc(doc(db, 'orgs/o1/consumerMarks/c1/events/ev1')));
      await assertFails(getDocs(collection(db, 'orgs/o1/consumerMarks')));
      await assertFails(getDocs(collection(db, 'orgs/o1/consumerMarks/c1/events')));
      await assertFails(getDoc(doc(db, 'orgs/o1/consumerMarks/c1')));
      await assertFails(setDoc(doc(db, 'orgs/o1/consumerMarks/c1'), { x: 1 }));
      await assertFails(setDoc(doc(db, 'orgs/o1/consumerMarks/c2/events/ev1'), { consumer: 'c2' }));
      await assertFails(updateDoc(doc(db, 'orgs/o1/consumerMarks/c1/events/ev1'), { at: 'x' }));
      await assertFails(deleteDoc(doc(db, 'orgs/o1/consumerMarks/c1/events/ev1')));
    }
  });

  it('[R-SEC-050] nobody can edit a domain event after it was created', async () => {
    for (const db of [unitAdmin(), orgAdmin()]) {
      await assertFails(updateDoc(doc(db, 'orgs/o1/domainEvents/ev1'), { processedBy: ['c1'] }));
    }
  });
});
