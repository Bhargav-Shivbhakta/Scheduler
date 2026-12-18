import { beforeEach, describe, expect, it } from 'vitest';
import { activateOrg, grantOrgAdmin, resolvePlatformOwner, revokeOrgAdmin } from './platform';
import { AUTH_TIME, makeWorld, orgDoc, person, seedWorld, type World } from './testing.fakes';

let w: World;
const owner = { uid: 'owner-1' };
const good = { agreementSignedAt: '2026-01-02', hecvatRef: 'HECVAT-9' };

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
  w.store.seed('orgs/orgC', { slug: 'c', ssoTenantId: 'tenant-c', status: 'pending' });
});

describe('resolvePlatformOwner', () => {
  const base = { uid: 'owner-1', authTime: AUTH_TIME, platformOwner: true, secondFactor: 'totp' };
  const listed = () => w.store.seed('system/platformOwners', { uids: ['owner-1'] });
  const deny = async (token: object) => {
    w.auth.issue('t', { ...base, ...token });
    return codeOf(resolvePlatformOwner('t', w.deps));
  };

  it('[R-ACC-002] accepts a listed owner with the claim, a second factor and a fresh sign-in', async () => {
    listed();
    w.auth.issue('ok', base);
    expect(await resolvePlatformOwner('ok', w.deps)).toEqual({ uid: 'owner-1' });
  });

  it('[R-ACC-002] refuses without the claim, second factor or a valid token', async () => {
    listed();
    expect(await deny({ platformOwner: false })).toBe('NOT_AUTHORIZED');
    expect(await deny({ secondFactor: undefined })).toBe('NOT_AUTHORIZED');
    expect(await codeOf(resolvePlatformOwner('nope', w.deps))).toBe('NOT_AUTHORIZED');
    expect(await codeOf(resolvePlatformOwner('', w.deps))).toBe('NOT_AUTHORIZED');
  });

  it('[R-ACC-002] refuses a tenant or organization member, even with the claim', async () => {
    listed();
    expect(await deny({ tenantId: 'tenant-a' })).toBe('NOT_AUTHORIZED');
    expect(await deny({ orgId: 'orgA', pid: 'padmin' })).toBe('NOT_AUTHORIZED');
  });

  it('[R-ACC-002] refuses an owner who is not in the allowlist document, or when there is none', async () => {
    expect(await deny({})).toBe('NOT_AUTHORIZED');
    w.store.seed('system/platformOwners', { uids: ['someone-else'] });
    expect(await deny({})).toBe('NOT_AUTHORIZED');
    w.store.seed('system/platformOwners', { uids: 'owner-1' });
    expect(await deny({})).toBe('NOT_AUTHORIZED');
  });

  it('[R-ACC-002] refuses a sign-in older than 7 days', async () => {
    listed();
    expect(await deny({ authTime: AUTH_TIME - 7 * 24 * 3600 - 120 })).toBe('NOT_AUTHORIZED');
    expect(await deny({ authTime: AUTH_TIME - 6 * 24 * 3600 })).toBe('OK');
  });
});

describe('activateOrg', () => {
  it('[R-PRV-017] activates with the agreement date and HECVAT reference, and audits it', async () => {
    const out = await w.run((d) => activateOrg(owner, 'orgC', good, d));
    expect(await w.store.get('orgs/orgC')).toMatchObject({
      status: 'active',
      hecvatRef: 'HECVAT-9',
    });
    expect(out.audit[0]).toMatchObject({
      action: 'org.activate',
      actorId: 'owner-1',
      target: 'orgs/orgC',
    });
  });
  it('[R-PRV-017] refuses without the agreement date or the HECVAT reference', async () => {
    const bad = [
      { hecvatRef: 'x' },
      { agreementSignedAt: 'not a date', hecvatRef: 'x' },
      { agreementSignedAt: '2026-01-02' },
      { agreementSignedAt: '2026-01-02', hecvatRef: '  ' },
      { agreementSignedAt: '2026-01-02', hecvatRef: 'x'.repeat(121) },
    ];
    for (const input of bad)
      expect(await codeOf(activateOrg(owner, 'orgC', input as never, w.deps))).toBe(
        'INVALID_INPUT',
      );
    expect(await codeOf(activateOrg(owner, 'orgC', undefined as never, w.deps))).toBe(
      'INVALID_INPUT',
    );
    expect(await w.store.get('orgs/orgC')).toMatchObject({ status: 'pending' });
  });
});

describe('activateOrg (2)', () => {
  it('[R-PRV-017] refuses an unknown organization or a bad ID', async () => {
    expect(await codeOf(activateOrg(owner, 'orgZ', good, w.deps))).toBe('INVALID_INPUT');
    expect(await codeOf(activateOrg(owner, '../x', good, w.deps))).toBe('INVALID_INPUT');
  });
});

describe('orgAdmins grant and revoke', () => {
  it('[R-ACC-003] grant sets the flag, forces re-sign-in, revokes tokens after commit and audits', async () => {
    person(w, 'orgA', 'pw1', 'worker1@a.test', { authUid: 'uid-w1' });
    w.tick(1000);
    const out = await w.run((d) => grantOrgAdmin(owner, 'orgA', 'pw1', d));
    expect(out.value.changed).toBe(true);
    expect(await w.store.get('orgs/orgA/people/pw1')).toMatchObject({ orgAdmin: true });
    expect(w.auth.revokeCalls).toEqual(['uid-w1']);
    expect(out.audit[0]).toMatchObject({ action: 'orgAdmin.grant', actorId: 'owner-1' });
  });
  it('[R-ACC-003] revoke clears the flag and revokes tokens; repeating changes nothing', async () => {
    person(w, 'orgA', 'padmin', 'oadmin@a.test', { authUid: 'uid-oa', orgAdmin: true });
    const out = await w.run((d) => revokeOrgAdmin(owner, 'orgA', 'padmin', d));
    expect(await w.store.get('orgs/orgA/people/padmin')).toMatchObject({ orgAdmin: false });
    expect(w.auth.revokeCalls).toEqual(['uid-oa']);
    expect(out.audit[0]).toMatchObject({ action: 'orgAdmin.revoke' });
    const again = await w.run((d) => revokeOrgAdmin(owner, 'orgA', 'padmin', d));
    expect(again).toEqual({ value: { changed: false }, audit: [], events: [] });
    expect(w.auth.revokeCalls).toHaveLength(1);
  });
  it('[R-ACC-003] a rolled-back change revokes nothing', async () => {
    person(w, 'orgA', 'pw1', 'worker1@a.test', { authUid: 'uid-w1' });
    await expect(
      w.run(async (d) => {
        await grantOrgAdmin(owner, 'orgA', 'pw1', d);
        throw new Error('later step failed');
      }),
    ).rejects.toThrow();
    expect(w.auth.revokeCalls).toEqual([]);
    expect(await w.store.get('orgs/orgA/people/pw1')).toMatchObject({ orgAdmin: false });
  });
});

describe('orgAdmins grant and revoke (2)', () => {
  it('[R-ACC-003] refuses unknown, removed or cross-organization people', async () => {
    person(w, 'orgA', 'gone', 'gone@a.test', { status: 'removed' });
    expect(await codeOf(grantOrgAdmin(owner, 'orgA', 'gone', w.deps))).toBe('INVALID_INPUT');
    expect(await codeOf(grantOrgAdmin(owner, 'orgB', 'pw1', w.deps))).toBe('INVALID_INPUT');
    expect(await codeOf(grantOrgAdmin(owner, 'orgA', 7, w.deps))).toBe('INVALID_INPUT');
  });
  it('[R-ACC-003] a person added back after removal never regains the organization-admin flag', async () => {
    person(w, 'orgA', 'old', 'old@a.test', { status: 'removed', orgAdmin: true });
    const { upsertPeopleFromRoster } = await import('./roster');
    const admin = { orgId: 'orgA', pid: 'pu1', oa: false, units: { u1: ['unit_admin' as const] } };
    await w.run((d) =>
      upsertPeopleFromRoster(
        admin,
        'orgs/orgA/units/u1',
        [{ email: 'old@a.test', displayName: 'Old' }],
        't1',
        d,
      ),
    );
    expect(await w.store.get('orgs/orgA/people/old')).toMatchObject({
      status: 'active',
      orgAdmin: false,
    });
  });
});

describe('organization fixture', () => {
  it('[R-PRV-017] seeded organizations carry agreement and HECVAT', () => {
    expect(orgDoc('t', 'p')).toMatchObject({ hecvatRef: 'HECVAT-TEST-1' });
  });
});
