import {
  assertFails,
  assertSucceeds,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import { collection, deleteDoc, doc, getDoc, getDocs, setDoc } from 'firebase/firestore';
import { afterAll, beforeAll, describe, it } from 'vitest';
import { claims, startEnv } from './rules-env';

let env: RulesTestEnvironment;
beforeAll(async () => {
  env = await startEnv('demo-identity-membership');
});
afterAll(async () => {
  await env.cleanup();
});

const as = (
  orgId: string,
  pid: string,
  u?: Record<string, number>,
  extra: Record<string, unknown> = { mfa: true },
) =>
  env
    .authenticatedContext(`uid-${orgId}-${pid}`, { ...claims(orgId, pid, u), ...extra })
    .firestore();
const m = (o: string, u: string, p: string) => `orgs/${o}/units/${u}/memberships/${p}`;
const list = (o: string, u: string) => `orgs/${o}/units/${u}/memberships`;

describe('memberships: self and unit admin', () => {
  it('[R-ACC-004] a person reads their own membership', async () => {
    await assertSucceeds(getDoc(doc(as('o1', 'p1', { u1: 4, u2: 4 }), m('o1', 'u1', 'p1'))));
    await assertSucceeds(getDoc(doc(as('o1', 'p1', { u1: 4, u2: 4 }), m('o1', 'u2', 'p1'))));
  });

  it('[R-ACC-004] a worker cannot read another person membership or list the unit', async () => {
    const db = as('o1', 'p1', { u1: 4 });
    await assertFails(getDoc(doc(db, m('o1', 'u1', 'p2'))));
    await assertFails(getDocs(collection(db, list('o1', 'u1'))));
  });

  it('[R-ACC-004] a unit admin reads and lists memberships of their own unit', async () => {
    const db = as('o1', 'p2', { u1: 1 });
    await assertSucceeds(getDoc(doc(db, m('o1', 'u1', 'p1'))));
    await assertSucceeds(getDocs(collection(db, list('o1', 'u1'))));
    await assertSucceeds(getDoc(doc(as('o1', 'p2', { u1: 3 }), m('o1', 'u1', 'p1'))));
  });
});

describe('memberships: wrong unit, role and organization', () => {
  it('[R-SEC-024] [R-ACC-004] a unit admin of u1 cannot read memberships of unit u2', async () => {
    const db = as('o1', 'p2', { u1: 1 });
    await assertFails(getDoc(doc(db, m('o1', 'u2', 'p1'))));
    await assertFails(getDocs(collection(db, list('o1', 'u2'))));
  });

  it('[R-SEC-024] host and worker flags are not unit admin', async () => {
    await assertFails(getDoc(doc(as('o1', 'p1', { u1: 6 }), m('o1', 'u1', 'p2'))));
    await assertFails(getDoc(doc(as('o1', 'p1', { u1: 2 }), m('o1', 'u1', 'p2'))));
  });

  it('[R-SEC-023] [R-SEC-017] a unit admin of another organization reads nothing here', async () => {
    const db = as('o2', 'p2', { u1: 1 });
    await assertFails(getDoc(doc(db, m('o1', 'u1', 'p1'))));
    await assertFails(getDocs(collection(db, list('o1', 'u1'))));
    await assertFails(getDoc(doc(db, m('o1', 'u1', 'p2'))));
  });

  it('[R-SEC-023] signed-out users read nothing', async () => {
    const db = env.unauthenticatedContext().firestore();
    await assertFails(getDoc(doc(db, m('o1', 'u1', 'p1'))));
  });

  it('[R-SEC-011] [R-SEC-013] no one writes memberships from the browser', async () => {
    const db = as('o1', 'p2', { u1: 1 });
    await assertFails(
      setDoc(doc(db, m('o1', 'u1', 'p1')), { roles: ['unit_admin'], active: true }),
    );
    await assertFails(setDoc(doc(db, m('o1', 'u1', 'p9')), { roles: ['worker'], active: true }));
    await assertFails(deleteDoc(doc(db, m('o1', 'u1', 'p1'))));
  });
});

describe('memberships: unit map omitted above 15 memberships', () => {
  it('[R-SEC-008] without the unit map, a unit admin is found from the membership document', async () => {
    const db = as('o1', 'p2');
    await assertSucceeds(getDoc(doc(db, m('o1', 'u1', 'p1'))));
    await assertSucceeds(getDocs(collection(db, list('o1', 'u1'))));
  });

  it('[R-SEC-008] without the unit map, the fallback still checks unit and role', async () => {
    await assertFails(getDoc(doc(as('o1', 'p2'), m('o1', 'u2', 'p1'))));
    await assertFails(getDoc(doc(as('o1', 'p1'), m('o1', 'u1', 'p2'))));
    await assertFails(getDoc(doc(as('o2', 'p2'), m('o1', 'u1', 'p1'))));
  });
});

describe('memberships: the document is the source of truth', () => {
  it('[R-SEC-008] [R-SEC-009] a token map that lacks the unit falls back to the membership document', async () => {
    const db = as('o1', 'p2', { u2: 4 });
    await assertSucceeds(getDoc(doc(db, m('o1', 'u1', 'p1'))));
    await assertFails(getDoc(doc(db, m('o1', 'u2', 'p1'))));
  });

  it('[R-SEC-009] an inactive unit_admin membership document grants nothing', async () => {
    await assertFails(getDoc(doc(as('o1', 'p3'), m('o1', 'u1', 'p1'))));
    await assertFails(getDoc(doc(as('o1', 'p3', { u2: 4 }), m('o1', 'u1', 'p1'))));
  });

  it('[R-SEC-009] a token without pid reads nothing through the fallback', async () => {
    const db = env.authenticatedContext('uid-x', { orgId: 'o1' }).firestore();
    await assertFails(getDoc(doc(db, m('o1', 'u1', 'p1'))));
    await assertFails(getDocs(collection(db, list('o1', 'u1'))));
  });
});

describe('memberships: admin access needs multi-factor proof', () => {
  const noMfa = {};

  it('[R-SEC-006] an admin with the unit map but no MFA proof reads nothing of others', async () => {
    const db = as('o1', 'p2', { u1: 1 }, noMfa);
    await assertFails(getDoc(doc(db, m('o1', 'u1', 'p1'))));
    await assertFails(getDocs(collection(db, list('o1', 'u1'))));
  });

  it('[R-SEC-006] an admin without the unit map and no MFA proof is refused by the document fallback', async () => {
    const db = as('o1', 'p2', undefined, noMfa);
    await assertFails(getDoc(doc(db, m('o1', 'u1', 'p1'))));
    await assertFails(getDocs(collection(db, list('o1', 'u1'))));
  });

  it('[R-SEC-006] a false mfa claim is not proof, and a person still reads their own membership', async () => {
    await assertFails(getDoc(doc(as('o1', 'p2', { u1: 1 }, { mfa: false }), m('o1', 'u1', 'p1'))));
    await assertSucceeds(getDoc(doc(as('o1', 'p2', { u1: 1 }, noMfa), m('o1', 'u1', 'p2'))));
  });

  it('[R-SEC-006] the mfa claim or an Identity Platform second factor lets the admin in, by claim and by document', async () => {
    await assertSucceeds(getDoc(doc(as('o1', 'p2', { u1: 1 }), m('o1', 'u1', 'p1'))));
    await assertSucceeds(getDoc(doc(as('o1', 'p2'), m('o1', 'u1', 'p1'))));
    const second = {
      firebase: { sign_in_provider: 'custom', sign_in_second_factor: 'totp', identities: {} },
    };
    await assertSucceeds(getDoc(doc(as('o1', 'p2', { u1: 1 }, second), m('o1', 'u1', 'p1'))));
    await assertSucceeds(getDoc(doc(as('o1', 'p2', undefined, second), m('o1', 'u1', 'p1'))));
  });
});

describe('sessions: the 7-day bound', () => {
  const aged = (days: number) => ({ auth_time: Math.floor(Date.now() / 1000) - days * 86400 });

  it('[R-SEC-007] reads stop for a token whose sign-in is older than 7 days', async () => {
    const old = (d: number) =>
      env.authenticatedContext('u', { ...claims('o1', 'p1', { u1: 4 }), ...aged(d) }).firestore();
    await assertSucceeds(getDoc(doc(old(6), m('o1', 'u1', 'p1'))));
    await assertFails(getDoc(doc(old(8), m('o1', 'u1', 'p1'))));
    await assertFails(getDoc(doc(old(8), 'orgs/o1/public/profile')));
  });
});
