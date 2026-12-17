import {
  assertFails,
  assertSucceeds,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import { deleteDoc, doc, getDoc, setDoc, updateDoc } from 'firebase/firestore';
import { afterAll, beforeAll, describe, it } from 'vitest';
import { claims, startEnv } from './rules-env';

let env: RulesTestEnvironment;
const request = 'orgs/o1/units/u1/overcapRequests/r1';

beforeAll(async () => {
  env = await startEnv('demo-overcap');
  await env.withSecurityRulesDisabled(async (ctx) => {
    await setDoc(doc(ctx.firestore(), request), { personId: 'p1', state: 'pending' });
  });
});
afterAll(async () => {
  await env.cleanup();
});

const as = (pid: string, u: Record<string, number>, mfa = false) =>
  env
    .authenticatedContext(`uid-o1-${pid}`, {
      ...claims('o1', pid, u),
      ...(mfa ? { mfa: true } : {}),
    })
    .firestore();

describe('over-the-limit requests', () => {
  it('[R-PRV-031] nobody reads a request from a browser: not the worker, not a unit admin', async () => {
    await assertFails(getDoc(doc(as('p1', { u1: 1 }), request)));
    await assertFails(getDoc(doc(as('p2', { u1: 4 }, true), request)));
    await assertFails(getDoc(doc(env.unauthenticatedContext().firestore(), request)));
  });

  it('[R-HRS-032] nobody writes a request from a browser', async () => {
    for (const db of [as('p1', { u1: 1 }), as('p2', { u1: 4 }, true)]) {
      await assertFails(setDoc(doc(db, request), { state: 'approved' }));
      await assertFails(updateDoc(doc(db, request), { state: 'approved' }));
      await assertFails(deleteDoc(doc(db, request)));
      await assertFails(
        setDoc(doc(db, 'orgs/o1/units/u1/overcapRequests/r2'), { state: 'pending' }),
      );
    }
  });

  it('the rules test environment can read what the server wrote', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await assertSucceeds(getDoc(doc(ctx.firestore(), request)));
    });
  });
});
