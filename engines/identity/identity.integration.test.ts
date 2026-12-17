import { beforeEach, describe, expect, it } from 'vitest';
import {
  appointAdmin,
  beforeSignIn,
  createUnit,
  deriveHostsFromSchedule,
  releaseOnRemoval,
  requireRole,
  resolveSession,
  resolveSessionChecked,
  upsertPeopleFromRoster,
  type Ctx,
} from './index';
import { AUTH_TIME, makeWorld, seedWorld, type World } from './testing.fakes';

let w: World;

async function codeOf(p: Promise<unknown>): Promise<string> {
  try {
    await p;
  } catch (e) {
    return (e as { code?: string }).code ?? 'UNTYPED';
  }
  return 'OK';
}

/** Signs a person in through the blocking function and returns a token for the session. */
async function signIn(email: string, subject: string, tenant: string, uid: string) {
  const provider = tenant === 'tenant-b' ? 'saml.beta' : 'saml.alpha';
  const event = signInEvent({ tenant, uid, provider, subject, email });
  const authTime = w.tick(60_000);
  const decision = await w.run((d) => beforeSignIn(event, d));
  const token = `token-${uid}`;
  const base = { uid, authTime, orgId: decision.orgId, pid: decision.pid };
  w.auth.issue(token, { ...base, tenantId: tenant, secondFactor: 'totp' });
  return { token, decision };
}

beforeEach(() => {
  w = makeWorld();
  seedWorld(w);
});

const signInEvent = (o: {
  tenant: string;
  uid: string;
  provider: string;
  subject: string;
  email: string;
}) => ({
  tenantId: o.tenant,
  authUid: o.uid,
  signInProviderId: o.provider,
  providers: [{ providerId: o.provider, uid: 'nameid' }],
  attributes: { eduPersonPrincipalName: o.subject },
  email: o.email,
});

describe('roster to sign-in to session', () => {
  it('[R-ACC-006] [R-SEC-003] [R-SEC-009] only a rostered person can sign in, and roles come from memberships', async () => {
    const unitAdmin = await signIn('u1admin@a.test', 'u1@alpha.test', 'tenant-a', 'uid-u1');
    const ctx = await resolveSession(unitAdmin.token, w.deps);
    const roster = [{ email: 'new.worker@a.test', displayName: 'New Worker' }];
    expect(await codeOf(signIn('new.worker@a.test', 'nw@alpha.test', 'tenant-a', 'uid-nw'))).toBe(
      'NOT_AUTHORIZED',
    );
    await w.run((d) => upsertPeopleFromRoster(ctx, 'orgs/orgA/units/u1', roster, 't1', d));
    const worker = await signIn('new.worker@a.test', 'nw@alpha.test', 'tenant-a', 'uid-nw');
    expect(worker.decision.claims.u).toEqual({ u1: 4 });
    const wctx = await resolveSession(worker.token, w.deps);
    expect(wctx.units).toEqual({ u1: ['worker'] });
    expect(() => requireRole(wctx, 'orgs/orgA/units/u1', 'unit_admin')).toThrow();
  });
  it('[R-ACC-005] [R-SEC-009] a host derived from a schedule import gets the host role in that unit only', async () => {
    const unitAdmin = await signIn('u1admin@a.test', 'u1@alpha.test', 'tenant-a', 'uid-u1');
    const ctx = await resolveSession(unitAdmin.token, w.deps);
    const rows = [{ email: 'teacher@a.test', displayName: 'Teacher T' }];
    await w.run((d) => deriveHostsFromSchedule(ctx, 'orgs/orgA/units/u1', rows, d));
    const host = await signIn('teacher@a.test', 'teacher@alpha.test', 'tenant-a', 'uid-t');
    const hctx = await resolveSession(host.token, w.deps);
    expect(hctx.units).toEqual({ u1: ['host'] });
    expect(() => requireRole(hctx, 'orgs/orgA/units/u2', 'host')).toThrow();
  });
});

describe('removal ends access', () => {
  it('[R-ACC-011] [R-ACC-012] after removal sign-in is denied and the old token is rejected', async () => {
    const worker = await signIn('worker1@a.test', 'w1@alpha.test', 'tenant-a', 'uid-w1');
    expect((await resolveSessionChecked(worker.token, w.deps)).units).toEqual({ u1: ['worker'] });
    const admin: Ctx = { orgId: 'orgA', pid: 'pu1', oa: false, units: { u1: ['unit_admin'] } };
    w.tick(60_000);
    const out = await w.run((d) => releaseOnRemoval(admin, 'orgs/orgA/units/u1', 'pw1', d));
    expect(out.events.map((e) => e.type)).toContain('person.removed');
    expect(w.auth.revokeCalls).toEqual(['uid-w1']);
    expect(await codeOf(resolveSession(worker.token, w.deps))).toBe('NOT_AUTHORIZED');
    expect(await codeOf(resolveSessionChecked(worker.token, w.deps))).toBe('NOT_AUTHORIZED');
    const again = signInEvent({
      tenant: 'tenant-a',
      uid: 'uid-w1',
      provider: 'saml.alpha',
      subject: 'w1@alpha.test',
      email: 'worker1@a.test',
    });
    expect(await codeOf(beforeSignIn(again, w.deps))).toBe('NOT_AUTHORIZED');
  });
});

const orgBAdmin: Ctx = { orgId: 'orgB', pid: 'pb1', oa: true, units: {} };
const unitAdminU2: Ctx = { orgId: 'orgA', pid: 'pu2', oa: false, units: { u2: ['unit_admin'] } };
const rows = [{ email: 'x@a.test', displayName: 'X' }];

describe('cross-tenant and cross-unit attempts on every function', () => {
  it('[R-SEC-013] [R-SEC-024] roster, schedule and removal are denied from another unit or organization', async () => {
    for (const caller of [orgBAdmin, unitAdminU2]) {
      const target = 'orgs/orgA/units/u1';
      expect(await codeOf(upsertPeopleFromRoster(caller, target, rows, 't1', w.deps))).toBe(
        'NOT_AUTHORIZED',
      );
      expect(await codeOf(deriveHostsFromSchedule(caller, target, rows, w.deps))).toBe(
        'NOT_AUTHORIZED',
      );
      expect(await codeOf(releaseOnRemoval(caller, target, 'pw1', w.deps))).toBe('NOT_AUTHORIZED');
    }
    expect(w.store.docs.has('orgs/orgA/units/u1/memberships/pw1')).toBe(true);
  });
  it('[R-SEC-013] [R-SEC-024] unit creation and admin appointment are denied from another organization or role', async () => {
    expect(await codeOf(createUnit(unitAdminU2, { name: 'X' }, w.deps))).toBe('NOT_AUTHORIZED');
    expect(await codeOf(appointAdmin(orgBAdmin, 'orgs/orgA/units/u1', 'pw1', w.deps))).toBe(
      'NOT_AUTHORIZED',
    );
    expect(await codeOf(appointAdmin(unitAdminU2, 'orgs/orgA/units/u2', 'pw1', w.deps))).toBe(
      'NOT_AUTHORIZED',
    );
    const created = await w.run((d) => createUnit(orgBAdmin, { name: 'B unit' }, d));
    expect(created.value.unitPath.startsWith('orgs/orgB/units/')).toBe(true);
  });
});

describe('cross-tenant and cross-unit attempts on every function (2)', () => {
  it('[R-ACC-003] [R-ACC-004] an organization admin appoints a unit admin who can then manage that unit only', async () => {
    const oa = await resolveSession(
      (await signIn('oadmin@a.test', 'oa@alpha.test', 'tenant-a', 'uid-oa')).token,
      w.deps,
    );
    await w.run((d) => appointAdmin(oa, 'orgs/orgA/units/u2', 'pw1', d));
    const worker = await signIn('worker1@a.test', 'w1@alpha.test', 'tenant-a', 'uid-w1');
    const ctx = await resolveSession(worker.token, w.deps);
    expect(() => requireRole(ctx, 'orgs/orgA/units/u2', 'unit_admin')).not.toThrow();
    expect(() => requireRole(ctx, 'orgs/orgA/units/u1', 'unit_admin')).toThrow();
    expect(
      await codeOf(upsertPeopleFromRoster(ctx, 'orgs/orgA/units/u1', rows, 't1', w.deps)),
    ).toBe('NOT_AUTHORIZED');
    w.store.seed('orgs/orgA/units/u2/terms/t1', { workerAccessEndsOn: '2026-05-21' });
    expect(
      await codeOf(upsertPeopleFromRoster(ctx, 'orgs/orgA/units/u2', rows, 't1', w.deps)),
    ).toBe('OK');
  });
  it('[R-SEC-005] [R-SEC-002] a person from organization B cannot sign in through organization A tenant', async () => {
    const event = signInEvent({
      tenant: 'tenant-a',
      uid: 'u',
      provider: 'saml.alpha',
      subject: 'b@beta.test',
      email: 'admin@b.test',
    });
    expect(await codeOf(beforeSignIn(event, w.deps))).toBe('NOT_AUTHORIZED');
  });
  it('[R-SEC-004] [R-SEC-009] a stolen token with another orgId claim cannot reach another organization', async () => {
    w.auth.issue('forged', { uid: 'x', authTime: AUTH_TIME, orgId: 'orgB', pid: 'pw1' });
    expect(await codeOf(resolveSession('forged', w.deps))).toBe('NOT_AUTHORIZED');
  });
});
