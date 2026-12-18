import { beforeEach, expect, it } from 'vitest';
import { emailHmac, isTrialRefusal, pepperCanary } from '@scheduler/engine-identity';
import type { MemoryRuntime } from './memory-runtime.fakes';
import { AT, PEPPER, T, trialRuntime } from './trial-handlers.fakes';
import { signInMethodOf, trialEventOf } from './trial-functions';
import { emailLinkEvent, ownerEmailLinkEvent } from './trial-event.fixtures';
import { ownerSignIn, trialEmailSend } from './trial-signin-handlers';
import { trialAdminList } from './trial-handlers';
import { codeOf } from './trial-handlers.fakes';

let rt: MemoryRuntime;
const OWNER = 'owner.me@sdsu.edu';
const runtime = () => ({
  runtime: rt,
  pepper: PEPPER,
  tenantId: 'sdsu-trial',
  quartersEnv: 'staging',
  projectId: 'scheduler-9f248',
  orgId: 'orgT',
});
const refusal = async (p: Promise<unknown>) => {
  try {
    await p;
  } catch (e) {
    return isTrialRefusal(e) ? e.code : 'UNTYPED';
  }
  return 'OK';
};
const signIn = (e = ownerEmailLinkEvent()) =>
  ownerSignIn({ ...trialEventOf(e), tenantId: e.data?.tenantId }, runtime());
const send = (email: string, tenantId?: string) =>
  trialEmailSend({ emailType: 'EMAIL_SIGN_IN', email, tenantId }, runtime());
const recordSend = (ageMs: number) =>
  rt.put(`system/trialLinkSends/platform_${emailHmac(PEPPER, OWNER)}`, {
    sends: [AT - ageMs],
    lastSentAt: new Date(AT - ageMs).toISOString(),
    expiresAt: new Date(AT + 86_400_000),
  });

beforeEach(() => {
  rt = trialRuntime();
  rt.put('system/environment', { kind: 'staging' });
  rt.put('system/platformOwners', {
    uids: [],
    testerEmailHmacs: [emailHmac(PEPPER, OWNER)],
    pepperCanary: pepperCanary(PEPPER),
  });
});

it('[R-ACC-023] a project-level link goes to the owner address only, and two other addresses get the same answer', async () => {
  expect(await refusal(send(OWNER))).toBe('OK');
  expect(rt.docs.has(`system/trialLinkSends/platform_${emailHmac(PEPPER, OWNER)}`)).toBe(true);
  const a = await refusal(send('stranger.a@sdsu.edu'));
  expect(a).toBe('NOT_ON_ROSTER');
  expect(await refusal(send('stranger.b@sdsu.edu'))).toBe(a);
  expect(await refusal(send('x@gmail.com'))).toBe('WRONG_ACCOUNT');
});

it('[R-ACC-023] the real no-tenant event has no tenantId, reads as emailLink, and signs the owner in with the claim and the uid recorded', async () => {
  const e = ownerEmailLinkEvent();
  expect(e.data?.tenantId).toBeUndefined();
  expect(signInMethodOf(e)).toBe('emailLink');
  recordSend(5 * 60_000);
  expect((await signIn(e)).claims).toEqual({ platformOwner: true });
  expect((rt.docs.get('system/platformOwners') as { uids: string[] }).uids).toEqual(['owner-uid']);
  await signIn(e);
  expect((rt.docs.get('system/platformOwners') as { uids: string[] }).uids).toEqual(['owner-uid']);
});

it('[R-ACC-023] every owner sign-in is audited in the trial org', async () => {
  recordSend(60_000);
  await signIn();
  await signIn();
  const entries = [...rt.docs.entries()].filter(
    ([k, v]) => k.includes('/audit/') && JSON.stringify(v).includes('owner.signIn'),
  );
  expect(entries).toHaveLength(2);
  expect(JSON.stringify(entries)).not.toContain('owner.me');
});

it('[R-ACC-023] any other project-level address is refused with the tester answer; an expired link, a tenant event and a password sign-in are refused', async () => {
  recordSend(60_000);
  expect(await refusal(signIn(ownerEmailLinkEvent('other@sdsu.edu')))).toBe('NOT_ON_ROSTER');
  expect(await refusal(signIn(ownerEmailLinkEvent('x@gmail.com')))).toBe('WRONG_ACCOUNT');
  recordSend(60 * 60_000);
  expect(await refusal(signIn())).toBe('LINK_EXPIRED');
  expect(await refusal(signIn(emailLinkEvent()))).toBe('WRONG_ACCOUNT');
  const pw = {
    ...ownerEmailLinkEvent(),
    eventType: 'providers/cloud.auth/eventTypes/user.beforeSignIn:password',
  };
  recordSend(60_000);
  expect(await refusal(signIn(pw as never))).toBe('WRONG_ACCOUNT');
  expect((rt.docs.get('system/platformOwners') as { uids: string[] }).uids).toEqual([]);
});

it('[R-ACC-023] it works on staging only, with the trial org configured', async () => {
  recordSend(60_000);
  rt.put('system/environment', { kind: 'production' });
  expect(await refusal(signIn())).toBe('ORG_INACTIVE');
  rt.put('system/environment', { kind: 'staging' });
  const e = ownerEmailLinkEvent();
  expect(
    await refusal(
      ownerSignIn({ ...trialEventOf(e), tenantId: undefined }, { ...runtime(), orgId: '' }),
    ),
  ).toBe('ORG_INACTIVE');
});

it('[R-ACC-002] trialAdmin.* needs a phone second factor: the signed-in owner with a phone factor lists, one with TOTP or none is refused', async () => {
  rt.put('system/platformOwners', {
    uids: ['owner'],
    testerEmailHmacs: [emailHmac(PEPPER, OWNER)],
    pepperCanary: pepperCanary(PEPPER),
  });
  expect(await codeOf(trialAdminList('tOwner', {}, rt))).toBe('ok');
  expect(await codeOf(trialAdminList('tOwnerTotp', {}, rt))).toBe(
    'permission-denied:NOT_AUTHORIZED',
  );
  expect(T).toBe('orgs/orgT');
});
