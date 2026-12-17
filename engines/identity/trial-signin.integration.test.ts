import { beforeEach, expect, it } from 'vitest';
import { isTrialRefusal } from './trial-errors';
import { beforeTrialSignIn, type TrialSignInEvent } from './trial-signin';
import type { World } from './testing.fakes';
import {
  ORG,
  PEPPER,
  STAGING,
  TENANT,
  seedSend,
  seedTester,
  trialOrgDoc,
  trialWorld,
} from './trial-testing.fakes';

let w: World;
const MIN = 60_000;
const event = (extra: Partial<TrialSignInEvent> = {}): TrialSignInEvent => ({
  tenantId: TENANT,
  authUid: 'uid-1',
  signInMethod: 'emailLink',
  email: 'tester.one@sdsu.edu',
  emailVerified: true,
  ...extra,
});
const attempt = (e: TrialSignInEvent, env = STAGING) =>
  w.run((d) => beforeTrialSignIn(e, { pepper: PEPPER, env }, d));
const codeOf = async (p: Promise<unknown>) => {
  try {
    await p;
  } catch (e) {
    return isTrialRefusal(e) ? e.code : 'UNTYPED';
  }
  return 'OK';
};
const setOrg = (extra: object) => w.store.seed(`orgs/${ORG}`, trialOrgDoc(extra));

beforeEach(() => {
  w = trialWorld();
  seedTester(w, 'p1', 'tester.one@sdsu.edu', ['worker']);
  seedSend(w, 'tester.one@sdsu.edu', 5 * MIN);
});

it('[R-SEC-064] a link 59:59 after the send is accepted and 60:00 is LINK_EXPIRED', async () => {
  w.store.docs.clear();
  w = trialWorld();
  seedTester(w, 'p1', 'tester.one@sdsu.edu');
  seedSend(w, 'tester.one@sdsu.edu', 59 * MIN + 59_000);
  expect(await codeOf(attempt(event()))).toBe('OK');
  w = trialWorld();
  seedTester(w, 'p1', 'tester.one@sdsu.edu');
  seedSend(w, 'tester.one@sdsu.edu', 60 * MIN);
  expect(await codeOf(attempt(event()))).toBe('LINK_EXPIRED');
});

it('[R-SEC-064] with no recorded send the link is LINK_EXPIRED; the latest send decides, not the first', async () => {
  w.store.docs.delete(
    `system/trialLinkSends/${[...w.store.docs.keys()].find((k) => k.includes('trialLinkSends'))?.split('/')[2]}`,
  );
  expect(await codeOf(attempt(event()))).toBe('LINK_EXPIRED');
  seedSend(w, 'tester.one@sdsu.edu', 61 * MIN);
  expect(await codeOf(attempt(event()))).toBe('LINK_EXPIRED');
  seedSend(w, 'tester.one@sdsu.edu', 1 * MIN);
  expect(await codeOf(attempt(event()))).toBe('OK');
});

it('[R-SEC-064] a password sign-in and an unverified address are refused with WRONG_ACCOUNT', async () => {
  expect(await codeOf(attempt(event({ signInMethod: 'password' })))).toBe('WRONG_ACCOUNT');
  expect(await codeOf(attempt(event({ emailVerified: false })))).toBe('WRONG_ACCOUNT');
  expect(await codeOf(attempt(event({ email: 'tester.one@gmail.com' })))).toBe('WRONG_ACCOUNT');
});

it('[R-SEC-004] [R-PRV-032] a listed tester gets claims, workers need no second factor, the subject is the email and the binding is audited once', async () => {
  const out = await attempt(event());
  expect(out.claims).toEqual({ orgId: ORG, pid: 'p1', oa: false, u: { u1: 4 } });
  expect(out.audit).toHaveLength(1);
  expect(out.audit[0]).toMatchObject({
    action: 'signin.bindSubject',
    after: { subject: 'email' },
  });
  const saved = await w.store.get<{ samlSubject: string; authUid: string }>(
    `orgs/${ORG}/people/p1`,
  );
  expect(saved).toMatchObject({ samlSubject: 'email:tester.one@sdsu.edu', authUid: 'uid-1' });
  const again = await attempt(event());
  expect(again.audit).toHaveLength(0);
});

it('[R-SEC-063] an unlisted or removed SDSU address is NOT_ON_ROSTER, the same for two different accounts', async () => {
  seedSend(w, 'stranger@sdsu.edu', MIN);
  seedSend(w, 'other@sdsu.edu', MIN);
  expect(await codeOf(attempt(event({ email: 'stranger@sdsu.edu' })))).toBe('NOT_ON_ROSTER');
  expect(await codeOf(attempt(event({ email: 'other@sdsu.edu' })))).toBe('NOT_ON_ROSTER');
  w.store.seed(`orgs/${ORG}/people/p1`, {
    ...(w.store.docs.get(`orgs/${ORG}/people/p1`) as object),
    status: 'removed',
  });
  expect(await codeOf(attempt(event()))).toBe('NOT_ON_ROSTER');
});

it('[R-SEC-063] another tenant, or an org that is not a trial org, is refused', async () => {
  expect(await codeOf(attempt(event({ tenantId: 'tenant-a' })))).toBe('WRONG_ACCOUNT');
  setOrg({ kind: 'standard' });
  expect(await codeOf(attempt(event()))).toBe('WRONG_ACCOUNT');
});

const ms = (extra: Partial<TrialSignInEvent> = {}) =>
  event({ signInMethod: 'microsoft.com', microsoftTid: 'sdsu-tid', ...extra });
it('[R-SEC-065] is refused while no IT approval row is recorded, whatever the tenant', async () => {
  setOrg({ microsoftTenantId: 'sdsu-tid' });
  expect(await codeOf(attempt(ms()))).toBe('WRONG_ACCOUNT');
});
it('[R-SEC-065] with the approval, only the SDSU tenant ID in tid gets in', async () => {
  setOrg({ microsoftTenantId: 'sdsu-tid', microsoftItApprovalRef: 'P-99' });
  expect(await codeOf(attempt(ms({ microsoftTid: 'other-tid' })))).toBe('WRONG_ACCOUNT');
  expect(await codeOf(attempt(ms({ microsoftTid: undefined })))).toBe('WRONG_ACCOUNT');
  expect(await codeOf(attempt(ms({ email: 'tester.one@outlook.com' })))).toBe('WRONG_ACCOUNT');
  expect(await codeOf(attempt(ms()))).toBe('OK');
});
it('[R-SEC-065] an approval ref that is not a P- row, or a missing tenant ID, never counts', async () => {
  setOrg({ microsoftTenantId: 'sdsu-tid', microsoftItApprovalRef: 'yes' });
  expect(await codeOf(attempt(ms()))).toBe('WRONG_ACCOUNT');
  setOrg({ microsoftTenantId: '', microsoftItApprovalRef: 'P-99' });
  expect(await codeOf(attempt(ms({ microsoftTid: '' })))).toBe('WRONG_ACCOUNT');
});

it('[R-PRV-032] production is always refused, and so is any project, runtime or environment document that is not staging', async () => {
  expect(await codeOf(attempt(event(), { ...STAGING, environmentKind: 'production' }))).toBe(
    'ORG_INACTIVE',
  );
  expect(await codeOf(attempt(event(), { ...STAGING, environmentKind: undefined }))).toBe(
    'ORG_INACTIVE',
  );
  expect(await codeOf(attempt(event(), { ...STAGING, projectId: 'scheduler-prod' }))).toBe(
    'ORG_INACTIVE',
  );
  expect(await codeOf(attempt(event(), { ...STAGING, quartersEnv: 'production' }))).toBe(
    'ORG_INACTIVE',
  );
  expect(await codeOf(attempt(event(), { ...STAGING, stagingProjects: [] }))).toBe('ORG_INACTIVE');
  expect(await codeOf(attempt(event()))).toBe('OK');
});
it('[R-PRV-032] after trialEndsAt, or exactly at it, or with no end date, the answer is ORG_INACTIVE', async () => {
  const now = new Date('2026-01-05T10:00:00.000Z');
  setOrg({ trialEndsAt: now });
  expect(await codeOf(attempt(event()))).toBe('ORG_INACTIVE');
  setOrg({ trialEndsAt: new Date(now.getTime() - 1) });
  expect(await codeOf(attempt(event()))).toBe('ORG_INACTIVE');
  setOrg({ trialEndsAt: undefined });
  expect(await codeOf(attempt(event()))).toBe('ORG_INACTIVE');
  setOrg({ status: 'suspended' });
  expect(await codeOf(attempt(event()))).toBe('ORG_INACTIVE');
});
it('[R-PRV-032] an end date more than 120 days after the start is refused', async () => {
  const start = new Date('2026-01-01T00:00:00.000Z');
  setOrg({
    trialStartsAt: start,
    trialEndsAt: new Date(start.getTime() + 120 * 86_400_000 + 60_000),
  });
  expect(await codeOf(attempt(event()))).toBe('ORG_INACTIVE');
  setOrg({ trialStartsAt: start, trialEndsAt: new Date(start.getTime() + 120 * 86_400_000) });
  expect(await codeOf(attempt(event()))).toBe('OK');
});

it('[R-PRV-032] the org found by tenant must be the configured trial org; another org on the same tenant is refused', async () => {
  const run = (orgId: string) =>
    w.run((d) => beforeTrialSignIn(event(), { pepper: PEPPER, env: STAGING, orgId }, d));
  expect(await codeOf(run(ORG))).toBe('OK');
  expect(await codeOf(run('someOtherOrg'))).toBe('WRONG_ACCOUNT');
});
