import {
  assertFails,
  assertSucceeds,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import { collection, doc, getDoc, getDocs, setDoc, deleteDoc } from 'firebase/firestore';
import { afterAll, beforeAll, describe, it } from 'vitest';
import { claims, startEnv } from './rules-env';

let env: RulesTestEnvironment;
beforeAll(async () => {
  env = await startEnv('demo-identity-people');
});
afterAll(async () => {
  await env.cleanup();
});

const as = (orgId: string, pid: string, u?: Record<string, number>) =>
  env.authenticatedContext(`uid-${orgId}-${pid}`, claims(orgId, pid, u)).firestore();
const subtree = ['booking/t1', 'busyBlocks/b1'];

describe('people documents and their subtree', () => {
  it('[R-SEC-021] [R-PRV-012] a person reads their own record and every subcollection document', async () => {
    const db = as('o1', 'p1');
    await assertSucceeds(getDoc(doc(db, 'orgs/o1/people/p1')));
    for (const s of subtree) await assertSucceeds(getDoc(doc(db, `orgs/o1/people/p1/${s}`)));
  });

  it('[R-IMP-019] enrollments are denied to everyone, the owner included', async () => {
    await assertFails(getDoc(doc(as('o1', 'p1'), 'orgs/o1/people/p1/enrollments/off1')));
    await assertFails(getDoc(doc(as('o1', 'p2', { u1: 1 }), 'orgs/o1/people/p1/enrollments/off1')));
  });

  it('[R-SEC-021] [R-PRV-012] another person of the same organization reads none of it', async () => {
    const db = as('o1', 'p2');
    await assertFails(getDoc(doc(db, 'orgs/o1/people/p1')));
    for (const s of subtree) await assertFails(getDoc(doc(db, `orgs/o1/people/p1/${s}`)));
  });

  it('[R-SEC-021] [R-SEC-023] a person of the same pid in another organization reads none of it', async () => {
    const db = as('o2', 'p1');
    await assertFails(getDoc(doc(db, 'orgs/o1/people/p1')));
    await assertFails(getDoc(doc(db, 'orgs/o1/people/p1/enrollments/off1')));
  });

  it('[R-SEC-021] ledgers are denied to everyone, the owner included, until their own rules exist', async () => {
    await assertFails(getDoc(doc(as('o1', 'p1'), 'orgs/o1/people/p1/ledgers/2027-W05')));
    await assertFails(getDocs(collection(as('o1', 'p1'), 'orgs/o1/people/p1/ledgers')));
    await assertFails(getDoc(doc(as('o1', 'p1'), 'orgs/o1/people/p1/unlisted/x')));
  });

  it('[R-SEC-021] a unit admin cannot read a worker person subtree (hours come only via functions)', async () => {
    const db = as('o1', 'p2', { u1: 1 });
    await assertFails(getDoc(doc(db, 'orgs/o1/people/p1/ledgers/2027-W05')));
    await assertFails(getDocs(collection(db, 'orgs/o1/people/p1/ledgers')));
  });

  it('[R-SEC-021] signed-out users and users with no claims read nothing', async () => {
    await assertFails(getDoc(doc(env.unauthenticatedContext().firestore(), 'orgs/o1/people/p1')));
    const bare = env.authenticatedContext('x').firestore();
    await assertFails(getDoc(doc(bare, 'orgs/o1/people/p1')));
  });

  it('[R-SEC-021] [R-SEC-011] the owner cannot write, create or delete anything under people', async () => {
    const db = as('o1', 'p1');
    await assertFails(setDoc(doc(db, 'orgs/o1/people/p1'), { status: 'active', orgAdmin: true }));
    await assertFails(setDoc(doc(db, 'orgs/o1/people/p1/booking/t1'), { assignments: [1] }));
    await assertFails(setDoc(doc(db, 'orgs/o1/people/pNew'), { emailLower: 'x' }));
    await assertFails(deleteDoc(doc(db, 'orgs/o1/people/p1/busyBlocks/b1')));
  });
});
