import {
  assertFails,
  assertSucceeds,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import { deleteDoc, doc, getDoc, setDoc, updateDoc } from 'firebase/firestore';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { claims, startEnv } from './rules-env';

let env: RulesTestEnvironment;
const slot = 'orgs/o1/units/u1/events/e1/slots/s1';
const priv = `${slot}/private/assignment`;
const drop = 'orgs/o1/units/u1/drops/d1';

beforeAll(async () => {
  env = await startEnv('demo-booking');
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await setDoc(doc(db, slot), {
      state: 'assigned',
      offeringId: 'off1',
      version: 2,
      updatedBy: 'system',
      held: false,
    });
    await setDoc(doc(db, 'orgs/o1/units/u1/offerings/off1'), { hostIds: ['p4'] });
    await setDoc(doc(db, priv), { assigneeId: 'p1', hostIds: ['p4'] });
    await setDoc(doc(db, drop), { personId: 'p1', slotId: 's1', late: false });
    await setDoc(doc(db, 'orgs/o1/units/u1/memberships/p4'), { roles: ['host'], active: true });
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

describe('slots', () => {
  it('members read a slot; others and the unauthenticated do not', async () => {
    await assertSucceeds(getDoc(doc(as('o1', 'p1', { u1: 4 }), slot)));
    await assertFails(getDoc(doc(as('o1', 'p9', { u2: 4 }), slot)));
    await assertFails(getDoc(doc(as('o2', 'p1', { u1: 4 }), slot)));
    await assertFails(getDoc(doc(env.unauthenticatedContext().firestore(), slot)));
  });

  it('[R-PRV-031] an event host cannot read the slot document, so no hold is ever visible to a host', async () => {
    await assertFails(getDoc(doc(as('o1', 'p4', { u1: 2 }), slot)));
    // the host still reads the private assignment, which is the same for every kind of hold
    await assertSucceeds(getDoc(doc(as('o1', 'p4', { u1: 2 }), priv)));
    // a host of some other event reads the slot like any other member
    await assertSucceeds(getDoc(doc(as('o1', 'p6', { u1: 2 }), slot)));
  });

  it('[R-SEC-011] no browser writes a slot or its assignment, an assignee or unit admin included', async () => {
    for (const db of [as('o1', 'p1', { u1: 4 }), as('o1', 'p2', { u1: 1 }, true)]) {
      await assertFails(setDoc(doc(db, slot), { state: 'assigned' }));
      await assertFails(updateDoc(doc(db, slot), { state: 'open' }));
      await assertFails(deleteDoc(doc(db, slot)));
      await assertFails(setDoc(doc(db, priv), { assigneeId: 'p1' }));
      await assertFails(updateDoc(doc(db, priv), { assigneeId: null }));
      await assertFails(deleteDoc(doc(db, priv)));
    }
  });
});

describe('public slot content', () => {
  it('[R-SEC-052] a unit member reads a slot and finds no worker ID in it', async () => {
    const snap = await assertSucceeds(getDoc(doc(as('o1', 'p5', { u1: 4 }), slot)));
    const data = snap.data() ?? {};
    expect(data['updatedBy']).toBe('system');
    expect(Object.keys(data)).not.toContain('assigneeId');
    expect(Object.keys(data)).not.toContain('holdBy');
    expect(JSON.stringify(data)).not.toContain('p1');
  });
});

describe('private assignment', () => {
  it('[R-SEC-020] the assignee and the event host read it', async () => {
    await assertSucceeds(getDoc(doc(as('o1', 'p1', { u1: 4 }), priv)));
    await assertSucceeds(getDoc(doc(as('o1', 'p4', { u1: 2 }), priv)));
  });

  it('[R-SEC-053] a unit admin cannot read it directly, by token or by membership document', async () => {
    await assertFails(getDoc(doc(as('o1', 'p2', { u1: 1 }, true), priv)));
    await assertFails(getDoc(doc(as('o1', 'p2', { u2: 1 }, true), priv)));
  });

  it('[R-SEC-020] another worker, a host of no such event, another unit or organization do not', async () => {
    await assertFails(getDoc(doc(as('o1', 'p5', { u1: 4 }), priv)));
    await assertFails(getDoc(doc(as('o1', 'p6', { u1: 2 }), priv)));
    await assertFails(getDoc(doc(as('o1', 'p5', { u2: 1 }, true), priv)));
    await assertFails(getDoc(doc(as('o1', 'p2', { u1: 1 }), priv)));
    await assertFails(getDoc(doc(as('o2', 'p1', { u1: 4 }), priv)));
    await assertFails(getDoc(doc(env.unauthenticatedContext().firestore(), priv)));
  });
});

describe('drops', () => {
  it('[R-SEC-053] the person it is about reads a drop; an admin, others and writers do not', async () => {
    await assertSucceeds(getDoc(doc(as('o1', 'p1', { u1: 4 }), drop)));
    await assertFails(getDoc(doc(as('o1', 'p2', { u1: 1 }, true), drop)));
    await assertFails(getDoc(doc(as('o1', 'p5', { u1: 4 }), drop)));
    await assertFails(getDoc(doc(as('o2', 'p1', { u1: 4 }), drop)));
    await assertFails(setDoc(doc(as('o1', 'p1', { u1: 4 }), drop), { late: true }));
    await assertFails(deleteDoc(doc(as('o1', 'p2', { u1: 1 }, true), drop)));
  });
});
