import {
  assertFails,
  assertSucceeds,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import { collection, doc, getDoc, getDocs, setDoc } from 'firebase/firestore';
import { afterAll, beforeAll, describe, it } from 'vitest';
import { claims, startEnv } from './rules-env';

let env: RulesTestEnvironment;
beforeAll(async () => {
  env = await startEnv('demo-identity-org');
});
afterAll(async () => {
  await env.cleanup();
});

const as = (orgId: string, pid: string, u?: Record<string, number>, oa = false) =>
  env.authenticatedContext(`uid-${orgId}-${pid}`, claims(orgId, pid, u, oa)).firestore();

describe('organization record and public profile', () => {
  it('[R-SEC-045] [R-SEC-017] members read the public profile of their own organization', async () => {
    await assertSucceeds(getDoc(doc(as('o1', 'p1'), 'orgs/o1/public/profile')));
  });

  it('[R-SEC-045] [R-SEC-023] members of another organization and signed-out users cannot', async () => {
    await assertFails(getDoc(doc(as('o2', 'p1'), 'orgs/o1/public/profile')));
    await assertFails(
      getDoc(doc(env.unauthenticatedContext().firestore(), 'orgs/o1/public/profile')),
    );
  });

  it('[R-SEC-045] nobody reads the organization record, not even an organization admin', async () => {
    await assertFails(getDoc(doc(as('o1', 'p1'), 'orgs/o1')));
    await assertFails(getDoc(doc(as('o1', 'p1', {}, true), 'orgs/o1')));
    await assertFails(getDocs(collection(as('o1', 'p1'), 'orgs')));
  });

  it('[R-SEC-045] [R-SEC-011] nobody writes the organization record or the profile', async () => {
    const db = as('o1', 'p1', {}, true);
    await assertFails(setDoc(doc(db, 'orgs/o1'), { status: 'active' }));
    await assertFails(setDoc(doc(db, 'orgs/o1/public/profile'), { name: 'Hacked' }));
  });
});
