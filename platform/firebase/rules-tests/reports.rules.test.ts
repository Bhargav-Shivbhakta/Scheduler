import {
  assertFails,
  assertSucceeds,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import { collectionGroup, doc, getDoc, getDocs, query, setDoc, where } from 'firebase/firestore';
import { afterAll, beforeAll, describe, it } from 'vitest';
import { claims, startEnv } from './rules-env';

let env: RulesTestEnvironment;
const CHECKIN = 'orgs/o1/units/u1/checkins/e1_p1';
const ASSIGNMENT = 'orgs/o1/units/u1/events/e1/slots/s1/private/assignment';
const LEDGER = 'orgs/o1/people/p1/ledgers/2027-W05';
const BOOKING = 'orgs/o1/people/p1/booking/t1';
const SUMMARY = 'orgs/o1/units/u1/summaries/2027-W05_2027-02';
const EXPORT = 'orgs/o1/units/u1/exports/f1';

beforeAll(async () => {
  env = await startEnv('demo-reports');
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await setDoc(doc(db, CHECKIN), {
      eventId: 'e1',
      personId: 'p1',
      unitId: 'u1',
      hostIds: ['p4'],
      status: 'present',
    });
    await setDoc(doc(db, ASSIGNMENT), { assigneeId: 'p1', hostIds: ['p4'] });
    await setDoc(doc(db, SUMMARY), { people: [] });
    await setDoc(doc(db, EXPORT), { name: 'x' });
  });
});
afterAll(async () => {
  await env.cleanup();
});

const as = (orgId: string, pid: string, u?: Record<string, number>, oa = false, mfa = true) =>
  env
    .authenticatedContext(`uid-${orgId}-${pid}`, {
      ...claims(orgId, pid, u, oa),
      ...(mfa ? { mfa: true } : {}),
    })
    .firestore();

const admins = {
  'unit admin of the unit': () => as('o1', 'p2', { u1: 1 }),
  'organization admin': () => as('o1', 'p9', undefined, true),
  'unit admin of another unit': () => as('o1', 'p2', { u2: 1 }),
  'unit admin of another organization': () => as('o2', 'p2', { u1: 1 }),
};

describe('admins read summary sources only through the reporting functions', () => {
  for (const [name, db] of Object.entries(admins)) {
    it(`[R-RPT-003] ${name} cannot read the hours ledger, the booking record, a check-in or an assignment`, async () => {
      for (const path of [LEDGER, BOOKING, CHECKIN, ASSIGNMENT])
        await assertFails(getDoc(doc(db(), path)));
    });
  }

  it('[R-RPT-003] an admin cannot list check-ins or assignments across the organization either', async () => {
    const db = as('o1', 'p2', { u1: 1 });
    await assertFails(getDocs(query(collectionGroup(db, 'checkins'), where('unitId', '==', 'u1'))));
    await assertFails(getDocs(query(collectionGroup(db, 'ledgers'), where('version', '>=', 0))));
  });
});

describe('the summary is never stored and an export is never in Firestore', () => {
  const everyone = {
    ...admins,
    worker: () => as('o1', 'p1', { u1: 4 }),
    host: () => as('o1', 'p4', { u1: 2 }),
    'signed out': () => env.unauthenticatedContext().firestore(),
  };
  for (const [name, db] of Object.entries(everyone)) {
    it(`[R-RPT-003] ${name} can neither read nor write a summary or an export document`, async () => {
      for (const path of [SUMMARY, EXPORT]) {
        await assertFails(getDoc(doc(db(), path)));
        await assertFails(setDoc(doc(db(), `${path}x`), { people: [] }));
      }
    });
  }
});

describe('a worker sees only their own records', () => {
  it('[R-RPT-011] a worker reads their own check-in (to ask for a correction) and no one else\u2019s', async () => {
    await assertSucceeds(getDoc(doc(as('o1', 'p1', { u1: 4 }), CHECKIN)));
    await assertFails(getDoc(doc(as('o1', 'p5', { u1: 4 }), CHECKIN)));
    await assertFails(getDoc(doc(as('o1', 'p5', { u1: 4 }), LEDGER)));
    await assertFails(getDoc(doc(as('o1', 'p1', { u1: 4 }), LEDGER)));
  });

  it('[R-RPT-014] a host and a worker cannot read a person document of another person', async () => {
    await assertFails(getDoc(doc(as('o1', 'p4', { u1: 2 }), 'orgs/o1/people/p1')));
    await assertFails(getDoc(doc(as('o1', 'p5', { u1: 4 }), 'orgs/o1/people/p1')));
    await assertFails(getDoc(doc(as('o1', 'p9', undefined, true), 'orgs/o1/people/p1')));
    await assertSucceeds(getDoc(doc(as('o1', 'p1', { u1: 4 }), 'orgs/o1/people/p1')));
  });
});
