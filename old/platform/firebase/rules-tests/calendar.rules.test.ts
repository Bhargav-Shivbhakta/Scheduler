import {
  assertFails,
  assertSucceeds,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import { collection, deleteDoc, doc, getDoc, getDocs, setDoc, updateDoc } from 'firebase/firestore';
import { afterAll, beforeAll, describe, it } from 'vitest';
import { claims, startEnv } from './rules-env';

let env: RulesTestEnvironment;
const event = { offeringId: 'off1', status: 'locked', version: 2, hostIds: ['p1'] };
beforeAll(async () => {
  env = await startEnv('demo-calendar');
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    for (const o of ['o1', 'o2']) {
      await setDoc(doc(db, `orgs/${o}/units/u1/events/e1`), event);
      await setDoc(doc(db, `orgs/${o}/people/p1/busyBlocks/b2`), { source: 'roster' });
    }
  });
});
afterAll(async () => {
  await env.cleanup();
});

const as = (orgId: string, pid: string, u?: Record<string, number>, mfa = false) =>
  env
    .authenticatedContext(`uid-${orgId}-${pid}`, {
      ...claims(orgId, pid, u),
      ...(mfa ? { mfa: true } : {}),
    })
    .firestore();
const path = 'orgs/o1/units/u1/events/e1';

describe('events', () => {
  it('[R-SEC-018] members of the unit read its events, by token role flags or by membership document', async () => {
    await assertSucceeds(getDoc(doc(as('o1', 'p1', { u1: 4 }), path)));
    await assertSucceeds(getDoc(doc(as('o1', 'p1', { u1: 2 }), path)));
    await assertSucceeds(getDocs(collection(as('o1', 'p1', { u1: 4 }), 'orgs/o1/units/u1/events')));
    await assertSucceeds(getDoc(doc(as('o1', 'p1'), path)));
    await assertSucceeds(getDoc(doc(as('o1', 'p2', { u1: 1 }, true), path)));
  });

  it('[R-SEC-018] people outside the unit, the organization or the roster read none', async () => {
    await assertFails(getDoc(doc(as('o1', 'p9', { u2: 4 }), path)));
    await assertFails(getDoc(doc(as('o2', 'p1', { u1: 4 }), path)));
    await assertFails(getDoc(doc(as('o1', 'p9'), path)));
    await assertFails(getDoc(doc(as('o1', 'p3'), path)));
    await assertFails(getDoc(doc(as('o1', 'p2'), path)));
    await assertFails(getDoc(doc(env.unauthenticatedContext().firestore(), path)));
  });

  it('[R-ACC-015] [R-SEC-011] no browser writes an event: host, worker and unit admin all fail', async () => {
    const writers = [
      as('o1', 'p1', { u1: 2 }),
      as('o1', 'p1', { u1: 4 }),
      as('o1', 'p2', { u1: 1 }, true),
    ];
    for (const db of writers) {
      await assertFails(setDoc(doc(db, path), { ...event, status: 'scheduled' }));
      await assertFails(updateDoc(doc(db, path), { status: 'cancelled' }));
      await assertFails(deleteDoc(doc(db, path)));
      await assertFails(setDoc(doc(db, 'orgs/o1/units/u1/events/e9'), event));
    }
  });
});

describe('busy blocks', () => {
  const block = 'orgs/o1/people/p1/busyBlocks/b1';
  it('[R-SEC-021] only the owner reads a busy block; no one else, an admin included', async () => {
    await assertSucceeds(getDoc(doc(as('o1', 'p1'), block)));
    await assertFails(getDoc(doc(as('o1', 'p2'), block)));
    await assertFails(getDoc(doc(as('o1', 'p2', { u1: 1 }, true), block)));
    await assertFails(getDoc(doc(as('o2', 'p1'), block)));
  });

  it('[R-SEC-021] [R-SEC-011] no client writes a busy block, its owner included (functions write it)', async () => {
    const db = as('o1', 'p1', { u1: 4 });
    await assertFails(setDoc(doc(db, 'orgs/o1/people/p1/busyBlocks/new'), { source: 'self' }));
    await assertFails(updateDoc(doc(db, 'orgs/o1/people/p1/busyBlocks/b2'), { source: 'self' }));
    await assertFails(deleteDoc(doc(db, 'orgs/o1/people/p1/busyBlocks/b2')));
  });
});
