import { beforeEach, expect, it } from 'vitest';
import { emailHmac, isTrialRefusal } from '@scheduler/engine-identity';
import type { MemoryRuntime } from './memory-runtime.fakes';
import { AT, PEPPER, T, UNIT, codeOf, trialRuntime } from './trial-handlers.fakes';
import { signInMethodOf, trialEventOf } from './trial-functions';
import { emailLinkEvent, microsoftEvent, passwordEvent } from './trial-event.fixtures';
import { trialSignIn } from './trial-signin-handlers';
import { trialAddClass } from './trial-handlers';

let rt: MemoryRuntime;
const run = (e: ReturnType<typeof emailLinkEvent>) =>
  trialSignIn(trialEventOf(e), {
    runtime: rt,
    pepper: PEPPER,
    tenantId: 'sdsu-trial',
    quartersEnv: 'staging',
    projectId: 'scheduler-9f248',
  });
const refusal = async (p: Promise<unknown>) => {
  try {
    await p;
  } catch (e) {
    return isTrialRefusal(e) ? e.code : 'UNTYPED';
  }
  return 'OK';
};
const withEmail = (email: string) =>
  emailLinkEvent({ data: { ...emailLinkEvent().data, email } as never });

beforeEach(() => {
  rt = trialRuntime();
  rt.put('system/environment', { kind: 'staging' });
  const hmac = emailHmac(PEPPER, 'isa@sdsu.edu');
  rt.put(`${T}/trialAllow/${hmac}`, { pid: 'isa', active: true, createdAt: 'x' });
  const sent = AT - 5 * 60_000;
  rt.put(`system/trialLinkSends/orgT_${hmac}`, {
    sends: [sent],
    lastSentAt: new Date(sent).toISOString(),
    expiresAt: new Date(AT + 86_400_000),
  });
});

it('[R-SEC-064] the sign-in method is read from the event type suffix, for real email-link, Microsoft and password events', () => {
  expect(emailLinkEvent().credential).toBeNull();
  expect(signInMethodOf(emailLinkEvent())).toBe('emailLink');
  expect(signInMethodOf(microsoftEvent('t'))).toBe('microsoft.com');
  expect(signInMethodOf(passwordEvent())).toBe('password');
});

it('[R-SEC-064] a real email-link event (credential null) signs a listed tester in; a password event is refused', async () => {
  expect((await run(withEmail('isa@sdsu.edu'))).claims).toMatchObject({
    orgId: 'orgT',
    pid: 'isa',
  });
  expect(await refusal(run(passwordEvent()))).toBe('WRONG_ACCOUNT');
});

it('[R-SEC-065] a real Microsoft event is accepted only with the approval and the SDSU tenant ID in tid', async () => {
  const org = rt.docs.get(T) as object;
  expect(await refusal(run(microsoftEvent('ms-tid')))).toBe('WRONG_ACCOUNT');
  rt.put(T, { ...org, microsoftTenantId: 'ms-tid', microsoftItApprovalRef: 'P-70' });
  expect(await refusal(run(microsoftEvent('other-tid')))).toBe('WRONG_ACCOUNT');
  expect(await refusal(run(microsoftEvent('ms-tid')))).not.toBe('WRONG_ACCOUNT');
});

const body = { unitPath: UNIT, courseCode: 'CS 160', title: 'Software Engineering', termId: 't1' };
const tok = (name: string, extra: object) =>
  rt.tokens.set(name, {
    uid: 'uid-coord',
    authTime: AT / 1000 - 60,
    orgId: 'orgT',
    pid: 'coord',
    tenantId: 'sdsu-trial',
    ...extra,
  });

it('[R-SEC-068] host and unit_admin callables need firebase.sign_in_second_factor = phone in the ID token; a custom mfa claim or another factor does not count', async () => {
  tok('noFactor', {});
  tok('customClaim', { mfa: true });
  tok('totp', { secondFactor: 'totp' });
  tok('phone', { secondFactor: 'phone' });
  const call = (t: string) => codeOf(trialAddClass(t, body, rt));
  expect(await call('noFactor')).toBe('permission-denied:NOT_AUTHORIZED');
  expect(await call('customClaim')).toBe('permission-denied:NOT_AUTHORIZED');
  expect(await call('totp')).toBe('permission-denied:NOT_AUTHORIZED');
  expect(await call('phone')).toBe('ok');
});

it('[R-SEC-068] a worker is unaffected: no second factor needed for worker callables, and sign-in itself never needs one', async () => {
  rt.tokens.set('isaNoFactor', {
    uid: 'uid-isa',
    authTime: AT / 1000 - 60,
    orgId: 'orgT',
    pid: 'isa',
    tenantId: 'sdsu-trial',
  });
  expect(await codeOf(trialAddClass('isaNoFactor', body, rt))).toBe(
    'permission-denied:NOT_AUTHORIZED',
  );
  rt.put(`${T}/people/coord`, { ...(rt.docs.get(`${T}/people/coord`) as object), authUid: null });
  const hmac = emailHmac(PEPPER, 'coord@sdsu.edu');
  rt.put(`${T}/trialAllow/${hmac}`, { pid: 'coord', active: true, createdAt: 'x' });
  rt.put(`system/trialLinkSends/orgT_${hmac}`, {
    sends: [AT - 60_000],
    lastSentAt: new Date(AT - 60_000).toISOString(),
    expiresAt: new Date(AT + 86_400_000),
  });
  expect((await run(withEmail('coord@sdsu.edu'))).claims).toMatchObject({ pid: 'coord' });
});
