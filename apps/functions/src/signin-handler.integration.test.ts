import { beforeEach, describe, expect, it } from 'vitest';
import { callableCode, signIn } from './identity-handlers';
import { MemoryRuntime, seedRuntime } from './memory-runtime.fakes';
import { toSignInEvent } from './sign-in-event';

let rt: MemoryRuntime;
beforeEach(() => {
  rt = new MemoryRuntime();
  seedRuntime(rt);
});

async function codeOf(p: Promise<unknown>): Promise<string> {
  try {
    await p;
  } catch (e) {
    return callableCode(e).code;
  }
  return 'ok';
}

const raw = {
  tenantId: 'tenant-a',
  uid: 'uid-w',
  signInProviderId: 'saml.alpha',
  providerData: [{ providerId: 'saml.alpha', uid: 'nameid-1' }],
  attributes: { eduPersonPrincipalName: 'w@alpha.test', email: 'worker@a.test' },
};

describe('sign-in handler', () => {
  it('[R-SEC-004] allows a rostered person, audits the first binding, denies an unknown one', async () => {
    const ok = await signIn(toSignInEvent(raw), rt);
    expect(ok.claims).toEqual({ orgId: 'orgA', pid: 'workerA', oa: false, u: { u1: 4 } });
    expect([...rt.docs.keys()].some((k) => k.startsWith('orgs/orgA/audit/'))).toBe(true);
    const stranger = toSignInEvent({
      ...raw,
      attributes: { ...raw.attributes, email: 'x@a.test', eduPersonPrincipalName: 'x@alpha.test' },
    });
    expect(await codeOf(signIn(stranger, rt))).toBe('permission-denied');
  });

  it('[R-SEC-004] a password-provider sign-in for a rostered email is denied', async () => {
    const pw = toSignInEvent({ ...raw, signInProviderId: 'password' });
    expect(await codeOf(signIn(pw, rt))).toBe('permission-denied');
  });
});

describe('sign-in event mapping', () => {
  it('[R-SEC-004] the mapper passes provider data through and reads email and amr from attributes', () => {
    const e = toSignInEvent({ ...raw, attributes: { ...raw.attributes, amr: ['mfa', 3] } });
    expect(e).toMatchObject({
      signInProviderId: 'saml.alpha',
      email: 'worker@a.test',
      amr: ['mfa', '3'],
    });
    expect(e.providers).toEqual([{ providerId: 'saml.alpha', uid: 'nameid-1' }]);
    expect(toSignInEvent({ ...raw, secondFactor: 'totp' }).secondFactor).toBe('totp');
    expect(toSignInEvent({ uid: 'u' })).toMatchObject({
      tenantId: '',
      signInProviderId: '',
      email: '',
      providers: [],
    });
  });

  it('[R-SEC-014] untyped errors become a generic internal error without details', () => {
    expect(callableCode(new Error('secret token abc'))).toEqual({
      code: 'internal',
      message: 'Something went wrong. Try again.',
    });
  });
});
