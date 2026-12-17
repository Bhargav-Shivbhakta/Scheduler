import {
  assertFails,
  assertSucceeds,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import {
  collection,
  collectionGroup,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  setDoc,
} from 'firebase/firestore';
import { afterAll, beforeAll, describe, it } from 'vitest';
import { claims, startEnv } from './rules-env';

let env: RulesTestEnvironment;
const SERVER_ONLY = [
  'orgs/o1/outbox/e1_unfilled_72_p1',
  'orgs/o1/notificationJobs/e1_slots_open',
  'orgs/o1/alertMarks/e1_t72',
  'orgs/o1/notificationSettings/current',
  'orgs/o1/calendarFeeds/0a1b2c',
  'orgs/o1/people/p1/feed/current',
];
const DEVICE = 'orgs/o1/people/p1/devices/d1';
const DEAD = 'orgs/o1/deadLetters/e1';
const PREFS = 'orgs/o1/people/p1/prefs/notifications';

beforeAll(async () => {
  env = await startEnv('demo-notifications');
  await env.withSecurityRulesDisabled(async (ctx) => {
    for (const path of SERVER_ONLY)
      await setDoc(doc(ctx.firestore(), path), { pid: 'p1', hash: '0a1b2c' });
    await setDoc(doc(ctx.firestore(), PREFS), { push: true });
    await setDoc(doc(ctx.firestore(), DEVICE), { token: 'x' });
    await setDoc(doc(ctx.firestore(), DEAD), { type: 'x' });
  });
});
afterAll(async () => {
  await env.cleanup();
});

const as = (orgId: string, pid: string, u?: Record<string, number>, oa = false) =>
  env.authenticatedContext(`uid-${orgId}-${pid}`, claims(orgId, pid, u, oa)).firestore();
const callers = {
  owner: () => as('o1', 'p1', { u1: 4 }),
  'unit admin': () => as('o1', 'p2', { u1: 1 }),
  'organization admin': () => as('o1', 'p3', undefined, true),
  'other organization': () => as('o2', 'p1'),
  'signed out': () => env.unauthenticatedContext().firestore(),
};

describe('outbox, jobs, markers, settings and feed token hashes are closed to every client', () => {
  for (const [name, db] of Object.entries(callers)) {
    it(`[R-NOT-013] ${name} cannot read, list, write or delete them`, async () => {
      for (const path of SERVER_ONLY) {
        await assertFails(getDoc(doc(db(), path)));
        await assertFails(setDoc(doc(db(), path), { hash: 'x' }));
        await assertFails(deleteDoc(doc(db(), path)));
      }
      await assertFails(getDocs(collection(db(), 'orgs/o1/outbox')));
      await assertFails(getDocs(collectionGroup(db(), 'outbox')));
      await assertFails(getDocs(collectionGroup(db(), 'calendarFeeds')));
      await assertFails(getDocs(collectionGroup(db(), 'devices')));
    });
  }
});

describe('device tokens and dead-lettered notices are closed to every client', () => {
  for (const [name, db] of Object.entries(callers)) {
    it(`[R-NOT-025] [R-NOT-029] ${name} cannot read, list, write or delete them`, async () => {
      for (const path of [DEVICE, DEAD]) {
        await assertFails(getDoc(doc(db(), path)));
        await assertFails(setDoc(doc(db(), path), { token: 'x' }));
        await assertFails(deleteDoc(doc(db(), path)));
      }
      await assertFails(getDocs(collectionGroup(db(), 'devices')));
      await assertFails(getDocs(collection(db(), 'orgs/o1/deadLetters')));
    });
  }
});

describe('a person reads only their own notification preferences', () => {
  it('[R-NOT-013] the owner reads them but cannot write them', async () => {
    await assertSucceeds(getDoc(doc(callers.owner(), PREFS)));
    await assertFails(setDoc(doc(callers.owner(), PREFS), { push: false }));
    await assertFails(deleteDoc(doc(callers.owner(), PREFS)));
  });
  for (const name of [
    'unit admin',
    'organization admin',
    'other organization',
    'signed out',
  ] as const) {
    it(`[R-NOT-013] ${name} cannot read another person's preferences`, async () => {
      await assertFails(getDoc(doc(callers[name](), PREFS)));
    });
  }
});
