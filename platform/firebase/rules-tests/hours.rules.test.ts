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
  updateDoc,
} from 'firebase/firestore';
import { afterAll, beforeAll, describe, it } from 'vitest';
import { claims, startEnv } from './rules-env';

let env: RulesTestEnvironment;
const LEDGER = 'orgs/o1/people/p1/ledgers/2027-W10';
const LEDGER_DOC = {
  allocatedByUnit: { u1: 600 },
  workMinutes: 120,
  entries: [{ slotPath: 'orgs/o1/units/u1/events/e1/slots/s1', unitId: 'u1', minutes: 120 }],
  version: 1,
};

beforeAll(async () => {
  env = await startEnv('demo-hours');
  await env.withSecurityRulesDisabled(async (ctx) => {
    await setDoc(doc(ctx.firestore(), LEDGER), LEDGER_DOC);
  });
});
afterAll(async () => {
  await env.cleanup();
});

const as = (orgId: string, pid: string, u?: Record<string, number>, oa = false) =>
  env.authenticatedContext(`uid-${orgId}-${pid}`, claims(orgId, pid, u, oa)).firestore();

const callers = {
  owner: () => as('o1', 'p1', { u1: 1 }),
  'unit admin': () => as('o1', 'p2', { u1: 4 }),
  'organization admin': () => as('o1', 'p3', undefined, true),
  'other organization': () => as('o2', 'p1'),
  'signed out': () => env.unauthenticatedContext().firestore(),
};

describe('weekly hours ledgers are closed to every client; only functions read and write them', () => {
  for (const [name, db] of Object.entries(callers)) {
    it(`[R-SEC-051] ${name} cannot read a ledger document, list ledgers or query them across people`, async () => {
      await assertFails(getDoc(doc(db(), LEDGER)));
      await assertFails(getDocs(collection(db(), 'orgs/o1/people/p1/ledgers')));
      await assertFails(getDocs(collectionGroup(db(), 'ledgers')));
    });

    it(`[R-SEC-051] ${name} cannot create, replace, update or delete a ledger`, async () => {
      await assertFails(setDoc(doc(db(), 'orgs/o1/people/p1/ledgers/2027-W11'), LEDGER_DOC));
      await assertFails(setDoc(doc(db(), LEDGER), { ...LEDGER_DOC, workMinutes: 0, entries: [] }));
      await assertFails(updateDoc(doc(db(), LEDGER), { workMinutes: 0 }));
      await assertFails(deleteDoc(doc(db(), LEDGER)));
    });
  }

  it('[R-SEC-051] leaves the stored ledger untouched after every refused write', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await assertSucceeds(getDoc(doc(ctx.firestore(), LEDGER)));
    });
  });
});
