import { beforeEach, expect, it } from 'vitest';
import { isTrialRefusal } from './trial-errors';
import { beforeTrialSignIn, type TrialSignInEvent } from './trial-signin';
import type { World } from './testing.fakes';
import { PEPPER, STAGING, TENANT, seedSend, seedTester, trialWorld } from './trial-testing.fakes';

let w: World;
const base: TrialSignInEvent = {
  tenantId: TENANT,
  authUid: 'uid-1',
  signInMethod: 'emailLink',
  email: 'coord@sdsu.edu',
  emailVerified: true,
};
const run = (e: Partial<TrialSignInEvent>) =>
  w.run((d) => beforeTrialSignIn({ ...base, ...e }, { pepper: PEPPER, env: STAGING }, d));
const codeOf = async (p: Promise<unknown>) => {
  try {
    await p;
  } catch (e) {
    return isTrialRefusal(e) ? e.code : 'UNTYPED';
  }
  return 'OK';
};

beforeEach(() => {
  w = trialWorld();
  seedSend(w, 'coord@sdsu.edu', 60_000);
});

it('[R-SEC-068] a tester holding unit_admin or host with no enrolled second factor is sent to enrollment, not signed in', async () => {
  for (const role of ['unit_admin', 'host']) {
    w = trialWorld();
    seedSend(w, 'coord@sdsu.edu', 60_000);
    seedTester(w, 'p1', 'coord@sdsu.edu', ['worker', role]);
    expect(await codeOf(run({}))).toBe('MFA_ENROLL_REQUIRED');
  }
});

it('[R-SEC-068] a worker-only tester signs in with the email link alone', async () => {
  seedTester(w, 'p1', 'coord@sdsu.edu', ['worker']);
  expect(await codeOf(run({}))).toBe('OK');
});

it('[R-SEC-068] with a second factor enrolled but not used the claims withhold the privileged roles; once used they carry them and mfa', async () => {
  seedTester(w, 'p1', 'coord@sdsu.edu', ['unit_admin']);
  const enrolled = await run({ secondFactorEnrolled: true });
  expect(enrolled.claims).toMatchObject({ oa: false });
  expect(enrolled.claims.mfa).toBeFalsy();
  expect(enrolled.claims.u).toEqual({});
  const used = await run({ secondFactorEnrolled: true, secondFactor: 'phone' });
  expect(used.claims).toMatchObject({ mfa: true, oa: false });
  expect(Object.keys(used.claims.u ?? {})).toEqual(['u1']);
});
