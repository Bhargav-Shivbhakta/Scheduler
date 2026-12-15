import { readFileSync } from 'node:fs';
import {
  assertFails,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { afterAll, beforeAll, describe, it } from 'vitest';

let env: RulesTestEnvironment;

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-scheduler',
    firestore: { rules: readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8') },
  });
});

afterAll(async () => {
  await env.cleanup();
});

describe('deny-all security rules', () => {
  it('[R-SEC-010] denies reads to signed-out and signed-in users', async () => {
    const anon = env.unauthenticatedContext().firestore();
    const user = env.authenticatedContext('u1', { orgId: 'o1' }).firestore();
    await assertFails(getDoc(doc(anon, 'orgs/o1/people/p1')));
    await assertFails(getDoc(doc(user, 'orgs/o1/people/p1')));
  });

  it('[R-SEC-011] denies every client write', async () => {
    const user = env.authenticatedContext('u1', { orgId: 'o1' }).firestore();
    await assertFails(setDoc(doc(user, 'orgs/o1/units/u1/events/e1'), { a: 1 }));
    await assertFails(setDoc(doc(user, 'anything/else'), { a: 1 }));
  });
});
