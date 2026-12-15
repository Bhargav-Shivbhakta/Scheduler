import { beforeEach, describe, expect, it } from 'vitest';
import { resolveSession, resolveSessionChecked } from './session';
import { makeWorld, member, person, seedWorld, type World } from './testing.fakes';

let w: World;
const token = (extra = {}) => ({
  uid: 'uid-pu1',
  authTime: 1_800_000_000,
  orgId: 'orgA',
  pid: 'pu1',
  ...extra,
});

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
  w.auth.issue('good', token());
});

describe('resolveSession', () => {
  it('[R-SEC-009] builds ctx from membership documents, not from token claims', async () => {
    member(w, 'orgA', 'u2', 'pu1', ['host']);
    w.auth.issue('claims-lie', token({ units: { u9: 7 }, oa: true }));
    const ctx = await resolveSession('claims-lie', w.deps);
    expect(ctx).toEqual({
      orgId: 'orgA',
      pid: 'pu1',
      oa: false,
      units: { u1: ['unit_admin'], u2: ['host'] },
    });
  });
  it('[R-SEC-009] ignores inactive memberships', async () => {
    w.store.seed('orgs/orgA/units/u1/memberships/pu1', { roles: ['unit_admin'], active: false });
    expect((await resolveSession('good', w.deps)).units).toEqual({});
  });
  it('[R-SEC-009] takes oa from the person document', async () => {
    w.auth.issue('admin', token({ uid: 'x', pid: 'padmin' }));
    expect((await resolveSession('admin', w.deps)).oa).toBe(true);
  });
  it('[R-SEC-009] rejects missing, empty and unknown tokens', async () => {
    expect(await codeOf(resolveSession(undefined, w.deps))).toBe('NOT_AUTHORIZED');
    expect(await codeOf(resolveSession('', w.deps))).toBe('NOT_AUTHORIZED');
    expect(await codeOf(resolveSession('nope', w.deps))).toBe('NOT_AUTHORIZED');
  });
  it('[R-SEC-009] rejects a token without orgId or pid', async () => {
    w.auth.issue('noclaims', { uid: 'u', authTime: 1_800_000_000 });
    expect(await codeOf(resolveSession('noclaims', w.deps))).toBe('NOT_AUTHORIZED');
  });
});

describe('resolveSession (2)', () => {
  it('[R-SEC-009] rejects removed people, suspended organizations and unknown people', async () => {
    person(w, 'orgA', 'gone', 'gone@a.test', { status: 'removed' });
    w.auth.issue('gone', token({ pid: 'gone' }));
    expect(await codeOf(resolveSession('gone', w.deps))).toBe('NOT_AUTHORIZED');
    w.auth.issue('ghost', token({ pid: 'ghost' }));
    expect(await codeOf(resolveSession('ghost', w.deps))).toBe('NOT_AUTHORIZED');
    w.store.seed('orgs/orgA', { slug: 'alpha', ssoTenantId: 'tenant-a', status: 'suspended' });
    expect(await codeOf(resolveSession('good', w.deps))).toBe('NOT_AUTHORIZED');
  });
  it('[R-SEC-009] rejects a token whose user is not the one bound to the person', async () => {
    w.store.seed('orgs/orgA/people/pu1', {
      ...(await w.store.get<object>('orgs/orgA/people/pu1')),
      authUid: 'someone-else',
    });
    expect(await codeOf(resolveSession('good', w.deps))).toBe('NOT_AUTHORIZED');
  });
  it('[R-SEC-009] rejects tokens issued before tokensValidAfter', async () => {
    const base = await w.store.get<object>('orgs/orgA/people/pu1');
    w.store.seed('orgs/orgA/people/pu1', { ...base, tokensValidAfter: '2030-01-01T00:00:00.000Z' });
    expect(await codeOf(resolveSession('good', w.deps))).toBe('NOT_AUTHORIZED');
  });
});

describe('resolveSessionChecked', () => {
  it('[R-SEC-009] also rejects tokens the provider reports as revoked', async () => {
    expect(await codeOf(resolveSession('good', w.deps))).toBe('OK');
    w.auth.revokedUids.add('uid-pu1');
    expect(await codeOf(resolveSession('good', w.deps))).toBe('OK');
    expect(await codeOf(resolveSessionChecked('good', w.deps))).toBe('NOT_AUTHORIZED');
  });
  it('[R-SEC-009] returns the same ctx for a valid token', async () => {
    expect(await resolveSessionChecked('good', w.deps)).toEqual(
      await resolveSession('good', w.deps),
    );
  });
});
