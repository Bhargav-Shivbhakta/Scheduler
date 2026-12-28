import { beforeEach, describe, expect, it } from 'vitest';
import { beforeSignIn, type SignInEvent } from './signin';
import { makeWorld, OPEN_WINDOW, orgDoc, person, seedWorld, T0, type World } from './testing.fakes';

let w: World;
const event = (extra: Partial<SignInEvent> = {}): SignInEvent => ({
  tenantId: 'tenant-a',
  authUid: 'uid-1',
  signInProviderId: 'saml.alpha',
  providers: [{ providerId: 'saml.alpha', uid: 'nameid-1' }],
  attributes: { eduPersonPrincipalName: 'worker1@alpha.test' },
  email: 'worker1@a.test',
  ...extra,
});
const deny = async (e: SignInEvent) => {
  try {
    await beforeSignIn(e, w.deps);
  } catch (err) {
    return (err as { code?: string }).code ?? 'UNTYPED';
  }
  return 'OK';
};
const setOrg = (extra: object) =>
  w.store.seed('orgs/orgA', orgDoc('tenant-a', 'saml.alpha', extra));

beforeEach(() => {
  w = makeWorld();
  seedWorld(w);
});

describe('beforeSignIn: binding and claims', () => {
  it('[R-SEC-004] binds the SSO subject on first sign-in, audits it and returns compact claims', async () => {
    const out = await w.run((d) => beforeSignIn(event(), d));
    expect(out.claims).toEqual({ orgId: 'orgA', pid: 'pw1', oa: false, u: { u1: 4 } });
    const saved = await w.store.get<{ samlSubject: string; authUid: string; lastActiveAt: Date }>(
      'orgs/orgA/people/pw1',
    );
    expect(saved).toMatchObject({
      samlSubject: 'eduPersonPrincipalName:worker1@alpha.test',
      authUid: 'uid-1',
    });
    expect(saved?.lastActiveAt.toISOString()).toBe(T0);
    expect(out.audit).toHaveLength(1);
    expect(out.audit[0]).toMatchObject({
      action: 'signin.bindSubject',
      target: 'orgs/orgA/people/pw1',
    });
  });
  it('[R-SEC-004] matches by subject afterwards, even if the email differs, without a second audit entry', async () => {
    await w.run((d) => beforeSignIn(event(), d));
    const out = await w.run((d) =>
      beforeSignIn(event({ authUid: 'uid-2', email: 'changed@a.test' }), d),
    );
    expect(out.pid).toBe('pw1');
    expect(out.audit).toEqual([]);
  });
  it('[R-SEC-004] a different subject cannot take over an already bound person', async () => {
    await w.run((d) => beforeSignIn(event(), d));
    const thief = event({ attributes: { eduPersonPrincipalName: 'thief@alpha.test' } });
    expect(await deny(thief)).toBe('NOT_AUTHORIZED');
  });
});

describe('beforeSignIn: binding and claims (2)', () => {
  it('[R-SEC-004] uses the provider user ID when the organization is configured for persistent_name_id', async () => {
    setOrg({ ssoSubjectAttribute: 'persistent_name_id' });
    const out = await w.run((d) => beforeSignIn(event({ attributes: {} }), d));
    expect(out.pid).toBe('pw1');
    expect((await w.store.get<{ samlSubject: string }>('orgs/orgA/people/pw1'))?.samlSubject).toBe(
      'persistent_name_id:nameid-1',
    );
    expect(
      await deny(event({ attributes: {}, providers: [{ providerId: 'password', uid: 'x' }] })),
    ).toBe('NOT_AUTHORIZED');
  });
  it('[R-SEC-003] [R-SEC-006] lets an organization admin with the IdP amr evidence sign in with the admin flag', async () => {
    setOrg({ mfaAmrValue: 'mfa' });
    const admin = event({
      email: 'oadmin@a.test',
      amr: ['mfa'],
      attributes: { eduPersonPrincipalName: 'oa@alpha.test' },
    });
    expect((await beforeSignIn(admin, w.deps)).claims).toEqual({
      orgId: 'orgA',
      pid: 'padmin',
      oa: true,
      mfa: true,
      u: {},
    });
  });
});

describe('beforeSignIn: binding and claims (3)', () => {
  it('[R-SEC-006] a second factor reported by the event is never cached as an mfa claim or admin bits', async () => {
    const admin = {
      ...event({ email: 'oadmin@a.test', attributes: { eduPersonPrincipalName: 'oa@alpha.test' } }),
      secondFactor: 'totp',
    };
    const claims = (await beforeSignIn(admin, w.deps)).claims;
    expect(claims).toEqual({ orgId: 'orgA', pid: 'padmin', oa: false, u: {} });
  });

  it('[R-SEC-006] without a second factor the claims carry no admin rights', async () => {
    const e = event({
      email: 'u1admin@a.test',
      attributes: { eduPersonPrincipalName: 'u1@alpha.test' },
    });
    expect((await beforeSignIn(e, w.deps)).claims.u).toEqual({});
    const adminNoMfa = event({
      email: 'oadmin@a.test',
      attributes: { eduPersonPrincipalName: 'oa@alpha.test' },
    });
    expect((await beforeSignIn(adminNoMfa, w.deps)).claims.oa).toBe(false);
    expect((await beforeSignIn(adminNoMfa, w.deps)).claims).not.toHaveProperty('mfa');
    const viaAmr = { ...e, attributes: { eduPersonPrincipalName: 'u1@alpha.test' } };
    setOrg({ mfaAmrValue: 'mfa' });
    const withAmr = (await beforeSignIn({ ...viaAmr, amr: ['mfa'] }, w.deps)).claims;
    expect(withAmr).toMatchObject({ u: { u1: 1 }, mfa: true });
  });
});

describe('beforeSignIn: provider and subject', () => {
  it('[R-SEC-001] [R-SEC-004] denies a password-provider sign-in even for a rostered email', async () => {
    expect(await deny(event({ signInProviderId: 'password' }))).toBe('NOT_AUTHORIZED');
    expect(await deny(event({ signInProviderId: 'google.com' }))).toBe('NOT_AUTHORIZED');
  });
  it('[R-SEC-001] [R-SEC-005] denies a provider that is not exactly the one configured', async () => {
    expect(await deny(event({ signInProviderId: 'saml.beta' }))).toBe('NOT_AUTHORIZED');
    expect(await deny(event({ signInProviderId: 'saml.alpha2' }))).toBe('NOT_AUTHORIZED');
    expect(await deny(event({ signInProviderId: '' }))).toBe('NOT_AUTHORIZED');
  });
  it('[R-SEC-004] denies when the configured subject attribute is missing or empty', async () => {
    expect(await deny(event({ attributes: {} }))).toBe('NOT_AUTHORIZED');
    expect(await deny(event({ attributes: { eduPersonPrincipalName: '  ' } }))).toBe(
      'NOT_AUTHORIZED',
    );
    expect(await deny(event({ attributes: { eduPersonPrincipalName: 42 } }))).toBe(
      'NOT_AUTHORIZED',
    );
  });
  it('[R-SEC-004] never binds on an email the IdP did not assert', async () => {
    expect(await deny(event({ email: '' }))).toBe('NOT_AUTHORIZED');
    expect(await deny(event({ email: '   ' }))).toBe('NOT_AUTHORIZED');
  });
  it('[R-SEC-004] denies incomplete events', async () => {
    expect(await deny(event({ authUid: '' }))).toBe('NOT_AUTHORIZED');
    expect(await deny({} as SignInEvent)).toBe('NOT_AUTHORIZED');
    expect(await deny(event({ tenantId: '' }))).toBe('NOT_AUTHORIZED');
  });
});

describe('beforeSignIn: organization and roster', () => {
  it('[R-SEC-002] [R-SEC-005] rejects unknown tenants and persons of another organization', async () => {
    expect(await deny(event({ tenantId: 'tenant-unknown' }))).toBe('NOT_AUTHORIZED');
    const b = event({
      attributes: { eduPersonPrincipalName: 'b@beta.test' },
      email: 'admin@b.test',
    });
    expect(await deny(b)).toBe('NOT_AUTHORIZED');
    const ok = { ...b, tenantId: 'tenant-b', signInProviderId: 'saml.beta' };
    expect(await deny(ok)).toBe('OK');
  });
  it('[R-PRV-017] needs an active organization with its agreement date and HECVAT reference', async () => {
    setOrg({ status: 'suspended' });
    expect(await deny(event())).toBe('NOT_AUTHORIZED');
    setOrg({ status: 'pending' });
    expect(await deny(event())).toBe('NOT_AUTHORIZED');
    setOrg({ agreementSignedAt: null });
    expect(await deny(event())).toBe('NOT_AUTHORIZED');
    setOrg({ hecvatRef: '' });
    expect(await deny(event())).toBe('NOT_AUTHORIZED');
    setOrg({});
    expect(await deny(event())).toBe('OK');
  });
  it('[R-SEC-003] rejects an account that is on no roster', async () => {
    expect(await deny(event({ email: 'stranger@a.test' }))).toBe('NOT_AUTHORIZED');
  });
});

describe('beforeSignIn: organization and roster (2)', () => {
  it('[R-SEC-003] rejects a person with no active membership or with removed status', async () => {
    person(w, 'orgA', 'idle', 'idle@a.test');
    const idle = event({
      email: 'idle@a.test',
      attributes: { eduPersonPrincipalName: 'idle@alpha.test' },
    });
    expect(await deny(idle)).toBe('NOT_AUTHORIZED');
    w.store.seed('orgs/orgA/units/u1/memberships/idle', { roles: ['worker'], active: false });
    expect(await deny(idle)).toBe('NOT_AUTHORIZED');
    w.store.seed('orgs/orgA/units/u1/memberships/idle', {
      roles: ['worker'],
      active: true,
      workerAccess: OPEN_WINDOW,
    });
    expect(await deny(idle)).toBe('OK');
    person(w, 'orgA', 'idle', 'idle@a.test', { status: 'removed' });
    expect(await deny(idle)).toBe('NOT_AUTHORIZED');
  });
});
