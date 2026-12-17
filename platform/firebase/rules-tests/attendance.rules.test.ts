import {
  assertFails,
  assertSucceeds,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import { deleteDoc, doc, getDoc, setDoc, updateDoc } from 'firebase/firestore';
import { afterAll, beforeAll, describe, it } from 'vitest';
import { claims, startEnv } from './rules-env';

let env: RulesTestEnvironment;
const checkin = 'orgs/o1/units/u1/checkins/e1_p1';

beforeAll(async () => {
  env = await startEnv('demo-attendance');
  await env.withSecurityRulesDisabled(async (ctx) => {
    await setDoc(doc(ctx.firestore(), checkin), {
      eventId: 'e1',
      personId: 'p1',
      unitId: 'u1',
      hostIds: ['p4'],
      status: 'present',
      method: 'code',
    });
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

describe('check-ins', () => {
  it('[R-CHK-018] the person checked in and the event host read the record', async () => {
    await assertSucceeds(getDoc(doc(as('o1', 'p1', { u1: 4 }), checkin)));
    await assertSucceeds(getDoc(doc(as('o1', 'p4', { u1: 2 }), checkin)));
  });

  it('[R-CHK-018] a unit admin cannot read it directly, by token or by membership document (T-41)', async () => {
    await assertFails(getDoc(doc(as('o1', 'p2', { u1: 1 }, true), checkin)));
    await assertFails(getDoc(doc(as('o1', 'p2', { u2: 1 }, true), checkin)));
  });

  it('another worker, another host, another organization and the signed-out do not', async () => {
    await assertFails(getDoc(doc(as('o1', 'p5', { u1: 4 }), checkin)));
    await assertFails(getDoc(doc(as('o1', 'p6', { u1: 2 }), checkin)));
    await assertFails(getDoc(doc(as('o2', 'p1', { u1: 4 }), checkin)));
    await assertFails(getDoc(doc(env.unauthenticatedContext().firestore(), checkin)));
  });

  it('no browser writes a check-in, the person, the host or an admin included', async () => {
    const people = [
      as('o1', 'p1', { u1: 4 }),
      as('o1', 'p4', { u1: 2 }),
      as('o1', 'p2', { u1: 1 }, true),
    ];
    for (const db of people) {
      await assertFails(setDoc(doc(db, checkin), { status: 'present' }));
      await assertFails(updateDoc(doc(db, checkin), { status: 'present' }));
      await assertFails(deleteDoc(doc(db, checkin)));
    }
  });
});
