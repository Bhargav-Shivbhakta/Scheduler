import {
  assertFails,
  assertSucceeds,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import { collection, deleteDoc, doc, getDoc, getDocs, setDoc } from 'firebase/firestore';
import { afterAll, beforeAll, describe, it } from 'vitest';
import { claims, startEnv } from './rules-env';

let env: RulesTestEnvironment;
const PATHS = [
  'orgs/o1/units/u1/imports/i1',
  'orgs/o1/units/u1/imports/i1/rows/0',
  'orgs/o1/units/u1/rosterSources/t1/members/k1',
  'orgs/o1/units/u1/removals/t1_p1',
  'orgs/o1/units/u1/removalsDue/t1_k1',
  'orgs/o1/units/u1/removalState/t1',
  'orgs/o1/destructionRecords/d1',
  'orgs/o1/legalHolds/h1',
  'orgs/o1/people/p1/enrollments/off1',
];

beforeAll(async () => {
  env = await startEnv('demo-import');
  await env.withSecurityRulesDisabled(async (ctx) => {
    for (const p of PATHS) await setDoc(doc(ctx.firestore(), p), { orgId: 'o1', unitId: 'u1' });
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

describe('import data is server-only', () => {
  it('[R-IMP-019] [R-SEC-011] a unit admin, the owner and signed-out users read none of it', async () => {
    const people = [as('o1', 'p2', { u1: 1 }, true), as('o1', 'p1', { u1: 4 }), as('o1', 'p3')];
    for (const db of [...people, env.unauthenticatedContext().firestore()])
      for (const p of PATHS) await assertFails(getDoc(doc(db, p)));
  });

  it('[R-IMP-019] no client lists a collection of import data', async () => {
    const db = as('o1', 'p2', { u1: 1 }, true);
    await assertFails(getDocs(collection(db, 'orgs/o1/units/u1/imports')));
    await assertFails(getDocs(collection(db, 'orgs/o1/units/u1/imports/i1/rows')));
    await assertFails(getDocs(collection(db, 'orgs/o1/units/u1/removalsDue')));
  });

  it('[R-IMP-019] [R-SEC-011] no client writes, edits or deletes any of it', async () => {
    const db = as('o1', 'p2', { u1: 1 }, true);
    for (const p of PATHS) {
      await assertFails(setDoc(doc(db, p), { x: 1 }));
      await assertFails(deleteDoc(doc(db, p)));
    }
    await assertFails(setDoc(doc(db, 'orgs/o1/units/u1/imports/new'), { x: 1 }));
  });

  it('[R-IMP-019] [R-SEC-023] another organization reads and writes none of it either', async () => {
    const db = as('o2', 'p2', { u1: 1 }, true);
    for (const p of PATHS) await assertFails(getDoc(doc(db, p)));
    await assertFails(setDoc(doc(db, PATHS[0] as string), { x: 1 }));
  });

  it('[R-IMP-019] the owner reads no enrollment either', async () => {
    await assertFails(getDoc(doc(as('o1', 'p1'), 'orgs/o1/people/p1/enrollments/off1')));
  });

  it('a person still reads their own booking record, which Import never exposes more of', async () => {
    await assertSucceeds(getDoc(doc(as('o1', 'p1'), 'orgs/o1/people/p1/booking/t1')));
  });
});
