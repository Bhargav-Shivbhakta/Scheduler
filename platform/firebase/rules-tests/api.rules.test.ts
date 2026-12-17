import { assertFails, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { collectionGroup, deleteDoc, doc, getDoc, getDocs, setDoc } from 'firebase/firestore';
import { afterAll, beforeAll, describe, it } from 'vitest';
import { claims, startEnv } from './rules-env';

let env: RulesTestEnvironment;
const SERVER_ONLY = [
  'orgs/o1/people/p1/enrolmentConfirmations/off1__t1',
  'orgs/o1/people/p1/readRate/current',
  'orgs/o1/people/p1/exportRate/current',
  'orgs/o1/people/p1/releasedByChange/e1',
];

beforeAll(async () => {
  env = await startEnv('demo-api');
  await env.withSecurityRulesDisabled(async (ctx) => {
    for (const path of SERVER_ONLY) await setDoc(doc(ctx.firestore(), path), { x: 1 });
  });
});
afterAll(async () => {
  await env.cleanup();
});

const as = (orgId: string, pid: string, u?: Record<string, number>, oa = false) =>
  env.authenticatedContext(`uid-${orgId}-${pid}`, claims(orgId, pid, u, oa)).firestore();
const callers = {
  owner: () => as('o1', 'p1', { u1: 4 }),
  'unit admin (the coordinator)': () => as('o1', 'p2', { u1: 1 }),
  'organization admin': () => as('o1', 'p3', undefined, true),
  'other organization': () => as('o2', 'p1'),
  'signed out': () => env.unauthenticatedContext().firestore(),
};

describe('the not-enrolled yes and the call counters are closed to every client', () => {
  for (const [name, db] of Object.entries(callers)) {
    it(`[R-API-001] [R-API-002] [R-API-011] [R-API-008] [R-API-016] ${name} cannot read, list, write or delete them`, async () => {
      for (const path of SERVER_ONLY) {
        await assertFails(getDoc(doc(db(), path)));
        await assertFails(setDoc(doc(db(), path), { x: 2 }));
        await assertFails(deleteDoc(doc(db(), path)));
      }
      await assertFails(getDocs(collectionGroup(db(), 'enrolmentConfirmations')));
    });
  }
});
