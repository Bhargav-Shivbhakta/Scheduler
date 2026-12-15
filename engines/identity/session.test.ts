import { beforeEach, describe, expect, it } from 'vitest';
import { requireRole } from './guards';
import { resolveSession, resolveSessionChecked } from './session';
import { AUTH_TIME, makeWorld, member, person, seedWorld, T0, type World } from './testing.fakes';

let w: World;
const token = (extra = {}) => ({
  uid: 'uid-pu1',
  authTime: AUTH_TIME,
  orgId: 'orgA',
  pid: 'pu1',
  tenantId: 'tenant-a',
  secondFactor: 'totp',
  ...extra,
});
const bound = (pid: string, email: string, extra = {}) =>
  person(w, 'orgA', pid, email, { authUid: `uid-${pid}`, ...extra });

async function codeOf(p: Promise<unknown>): Promise<string> {
  try {
    await p;
  } catch (e) {
    return (e as { code?: string }).code ?? 'UNTYPED';
  }
  return 'OK';
}

beforeEach(() => {
  w = makeWorld();
  seedWorld(w);
  bound('pu1', 'u1admin@a.test');
  bound('padmin', 'oadmin@a.test', { orgAdmin: true });
  bound('pw1', 'worker1@a.test');
  w.auth.issue('good', token());
});

describe('resolveSession: source of truth', () => {
  it('[R-SEC-009] builds ctx from membership documents, not from token claims', async () => {
    member(w, 'orgA', 'u2', 'pu1', ['host']);
    w.auth.issue('lie', token({ units: { u9: 7 }, oa: true }));
    const ctx = await resolveSession('lie', w.deps);
    expect(ctx).toEqual({
      orgId: 'orgA',
      pid: 'pu1',
      oa: false,
      units: { u1: ['unit_admin'], u2: ['host'] },
    });
  });

  it('[R-SEC-009] ignores inactive memberships and takes oa from the person document', async () => {
    w.store.seed('orgs/orgA/units/u1/memberships/pu1', { roles: ['unit_admin'], active: false });
    expect((await resolveSession('good', w.deps)).units).toEqual({});
    w.auth.issue('admin', token({ uid: 'uid-padmin', pid: 'padmin' }));
    expect((await resolveSession('admin', w.deps)).oa).toBe(true);
  });

  it('[R-SEC-009] rejects missing, empty and unknown tokens and tokens without claims', async () => {
    expect(await codeOf(resolveSession(undefined, w.deps))).toBe('NOT_AUTHORIZED');
    expect(await codeOf(resolveSession('', w.deps))).toBe('NOT_AUTHORIZED');
    expect(await codeOf(resolveSession('nope', w.deps))).toBe('NOT_AUTHORIZED');
    w.auth.issue('bare', { uid: 'u', authTime: AUTH_TIME });
    expect(await codeOf(resolveSession('bare', w.deps))).toBe('NOT_AUTHORIZED');
  });

  it('[R-SEC-009] rejects removed, unknown people and a suspended organization', async () => {
    bound('gone', 'gone@a.test', { status: 'removed' });
    w.auth.issue('gone', token({ uid: 'uid-gone', pid: 'gone' }));
    expect(await codeOf(resolveSession('gone', w.deps))).toBe('NOT_AUTHORIZED');
    w.auth.issue('ghost', token({ pid: 'ghost' }));
    expect(await codeOf(resolveSession('ghost', w.deps))).toBe('NOT_AUTHORIZED');
    w.store.seed('orgs/orgA', { ssoTenantId: 'tenant-a', status: 'suspended' });
    expect(await codeOf(resolveSession('good', w.deps))).toBe('NOT_AUTHORIZED');
  });
});

describe('resolveSession: fails closed', () => {
  it('[R-SEC-009] [R-SEC-005] requires the token user to be the bound user, and a bound user at all', async () => {
    w.auth.issue('other', token({ uid: 'someone-else' }));
    expect(await codeOf(resolveSession('other', w.deps))).toBe('NOT_AUTHORIZED');
    bound('pu1', 'u1admin@a.test', { authUid: null });
    expect(await codeOf(resolveSession('good', w.deps))).toBe('NOT_AUTHORIZED');
  });

  it('[R-SEC-005] [R-SEC-009] requires the token tenant to be the organization tenant', async () => {
    w.auth.issue('b', token({ tenantId: 'tenant-b' }));
    w.auth.issue('none', token({ tenantId: undefined }));
    expect(await codeOf(resolveSession('b', w.deps))).toBe('NOT_AUTHORIZED');
    expect(await codeOf(resolveSession('none', w.deps))).toBe('NOT_AUTHORIZED');
  });

  it('[R-SEC-009] rejects tokens issued before tokensValidAfter', async () => {
    bound('pu1', 'u1admin@a.test', { tokensValidAfter: new Date(Date.parse(T0) - 30_000) });
    expect(await codeOf(resolveSession('good', w.deps))).toBe('NOT_AUTHORIZED');
  });

  it('[R-SEC-009] the checked variant also rejects revoked tokens', async () => {
    w.auth.revokedUids.add('uid-pu1');
    expect(await codeOf(resolveSession('good', w.deps))).toBe('OK');
    expect(await codeOf(resolveSessionChecked('good', w.deps))).toBe('NOT_AUTHORIZED');
    w.auth.revokedUids.clear();
    expect(await resolveSessionChecked('good', w.deps)).toEqual(
      await resolveSession('good', w.deps),
    );
  });
});

describe('resolveSession: multi-factor for admins', () => {
  it('[R-SEC-006] without a second factor admin roles are withheld and the app is told', async () => {
    w.auth.issue('nomfa', token({ secondFactor: undefined }));
    member(w, 'orgA', 'u1', 'pu1', ['unit_admin', 'host']);
    const ctx = await resolveSession('nomfa', w.deps);
    expect(ctx).toMatchObject({ oa: false, units: { u1: ['host'] }, mfaRequired: true });
    expect(() => requireRole(ctx, 'orgs/orgA/units/u1', 'unit_admin')).toThrow(/second factor/);
  });

  it('[R-SEC-006] an organization admin without a second factor is not an org admin', async () => {
    w.auth.issue('oa', token({ uid: 'uid-padmin', pid: 'padmin', secondFactor: undefined }));
    const ctx = await resolveSession('oa', w.deps);
    expect(ctx).toMatchObject({ oa: false, mfaRequired: true });
    expect(
      await codeOf(Promise.resolve().then(() => requireRole(ctx, 'orgs/orgA', 'org_admin'))),
    ).toBe('MFA_REQUIRED');
  });

  it('[R-SEC-006] the mfa claim set at sign-in counts, with no amr on the token', async () => {
    w.auth.issue('claim', token({ secondFactor: undefined, mfa: true }));
    expect((await resolveSession('claim', w.deps)).units).toEqual({ u1: ['unit_admin'] });
  });

  it('[R-SEC-006] a token with neither a second factor nor the mfa claim is denied admin', async () => {
    w.auth.issue('none', token({ secondFactor: undefined, mfa: false }));
    w.auth.issue('amrOnly', token({ secondFactor: undefined, amr: ['mfa'] }));
    for (const t of ['none', 'amrOnly']) {
      const ctx = await resolveSession(t, w.deps);
      expect(ctx).toMatchObject({ units: {}, mfaRequired: true });
    }
  });

  it('[R-SEC-006] workers need no second factor', async () => {
    w.auth.issue('w', token({ uid: 'uid-pw1', pid: 'pw1', secondFactor: undefined }));
    expect(await resolveSession('w', w.deps)).toMatchObject({ units: { u1: ['worker'] } });
  });
});

describe('resolveSession: session expiry', () => {
  const at = (ms: number) => new Date(Date.parse(T0) + ms);
  const H = 3_600_000;

  it('[R-SEC-007] ends the session after 12 hours without activity', async () => {
    bound('pu1', 'u1admin@a.test', { lastActiveAt: at(-12 * H - 1000) });
    expect(await codeOf(resolveSession('good', w.deps))).toBe('SESSION_EXPIRED');
    bound('pu1', 'u1admin@a.test', { lastActiveAt: at(-11 * H) });
    expect(await codeOf(resolveSession('good', w.deps))).toBe('OK');
  });

  it('[R-SEC-007] ends the session 7 days after sign-in however active', async () => {
    bound('pu1', 'u1admin@a.test', { tokensValidAfter: new Date('2025-01-01T00:00:00Z') });
    w.auth.issue('old', token({ authTime: AUTH_TIME - 7 * 24 * 3600 - 120 }));
    expect(await codeOf(resolveSession('old', w.deps))).toBe('SESSION_EXPIRED');
  });

  it('[R-SEC-007] both limits are set per organization', async () => {
    const org = await w.store.get<object>('orgs/orgA');
    w.store.seed('orgs/orgA', { ...org, sessionIdleHours: 1, sessionMaxDays: 1 });
    bound('pu1', 'u1admin@a.test', { lastActiveAt: at(-2 * H) });
    expect(await codeOf(resolveSession('good', w.deps))).toBe('SESSION_EXPIRED');
    bound('pu1', 'u1admin@a.test', { lastActiveAt: at(-60_000) });
    w.auth.issue('day', token({ authTime: AUTH_TIME - 25 * 3600 }));
    expect(await codeOf(resolveSession('day', w.deps))).toBe('SESSION_EXPIRED');
  });

  it('[R-SEC-007] a person who never recorded activity has no live session', async () => {
    bound('pu1', 'u1admin@a.test', { lastActiveAt: null });
    expect(await codeOf(resolveSession('good', w.deps))).toBe('SESSION_EXPIRED');
  });

  it('[R-SEC-007] records activity at most every 15 minutes', async () => {
    bound('pu1', 'u1admin@a.test', { lastActiveAt: at(-5 * 60_000) });
    await w.run((d) => resolveSession('good', d));
    const fresh = await w.store.get<{ lastActiveAt: Date }>('orgs/orgA/people/pu1');
    expect(fresh?.lastActiveAt.getTime()).toBe(at(-5 * 60_000).getTime());
    bound('pu1', 'u1admin@a.test', { lastActiveAt: at(-20 * 60_000) });
    await w.run((d) => resolveSession('good', d));
    const touched = await w.store.get<{ lastActiveAt: Date }>('orgs/orgA/people/pu1');
    expect(touched?.lastActiveAt.getTime()).toBe(at(0).getTime());
  });
});
