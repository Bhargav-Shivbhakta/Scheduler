import { beforeEach, describe, expect, it } from 'vitest';
import { beforeSignIn, type SignInEvent } from './signin';
import { makeWorld, person, seedWorld, type World } from './testing.fakes';

let w: World;
const event = (extra: Partial<SignInEvent> = {}): SignInEvent => ({
  tenantId: 'tenant-a',
  authUid: 'uid-1',
  subject: { kind: 'eppn', value: 'worker1@alpha.test' },
  email: 'worker1@a.test',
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
});

describe('beforeSignIn', () => {
  it('[R-SEC-004] binds the SSO subject on first sign-in and returns compact claims', async () => {
    const out = await w.run((d) => beforeSignIn(event(), d));
    expect(out.claims).toEqual({ orgId: 'orgA', pid: 'pw1', oa: false, u: { u1: 4 } });
    const saved = await w.store.get<{ samlSubject: string; authUid: string }>(
      'orgs/orgA/people/pw1',
    );
    expect(saved?.samlSubject).toBe('eppn:worker1@alpha.test');
    expect(saved?.authUid).toBe('uid-1');
  });
  it('[R-SEC-004] matches by subject afterwards, even if the email differs', async () => {
    await w.run((d) => beforeSignIn(event(), d));
    const again = event({ authUid: 'uid-2', email: 'changed@a.test' });
    const out = await w.run((d) => beforeSignIn(again, d));
    expect(out.pid).toBe('pw1');
  });
  it('[R-SEC-004] does not let a different subject take over an already bound person', async () => {
    await w.run((d) => beforeSignIn(event(), d));
    const thief = event({ subject: { kind: 'eppn', value: 'thief@alpha.test' } });
    expect(await codeOf(beforeSignIn(thief, w.deps))).toBe('NOT_AUTHORIZED');
  });
});

describe('beforeSignIn (2)', () => {
  it('[R-SEC-004] refuses a sign-in with no stable identifier', async () => {
    const bad = {
      ...event(),
      subject: { kind: 'email', value: 'a@b.test' },
    } as unknown as SignInEvent;
    expect(await codeOf(beforeSignIn(bad, w.deps))).toBe('INVALID_INPUT');
    expect(
      await codeOf(beforeSignIn(event({ subject: { kind: 'eppn', value: ' ' } }), w.deps)),
    ).toBe('INVALID_INPUT');
    expect(await codeOf(beforeSignIn(event({ tenantId: '' }), w.deps))).toBe('INVALID_INPUT');
    expect(await codeOf(beforeSignIn(event({ authUid: '' }), w.deps))).toBe('INVALID_INPUT');
    expect(await codeOf(beforeSignIn({} as SignInEvent, w.deps))).toBe('INVALID_INPUT');
  });
  it('[R-SEC-002] rejects a tenant that belongs to no organization', async () => {
    expect(await codeOf(beforeSignIn(event({ tenantId: 'tenant-unknown' }), w.deps))).toBe(
      'NOT_AUTHORIZED',
    );
  });
  it('[R-SEC-002] rejects accounts of an organization that is not active', async () => {
    w.store.seed('orgs/orgA', { slug: 'alpha', ssoTenantId: 'tenant-a', status: 'suspended' });
    expect(await codeOf(beforeSignIn(event(), w.deps))).toBe('NOT_AUTHORIZED');
  });
  it('[R-SEC-005] a person of organization B cannot sign in through organization A tenant', async () => {
    const b = event({ subject: { kind: 'eppn', value: 'admin@beta.test' }, email: 'admin@b.test' });
    expect(await codeOf(beforeSignIn(b, w.deps))).toBe('NOT_AUTHORIZED');
    expect(await codeOf(beforeSignIn({ ...b, tenantId: 'tenant-b' }, w.deps))).toBe('OK');
  });
});

describe('beforeSignIn (3)', () => {
  it('[R-SEC-003] rejects a university account that is on no roster', async () => {
    const stranger = event({
      email: 'stranger@a.test',
      subject: { kind: 'eppn', value: 's@alpha.test' },
    });
    expect(await codeOf(beforeSignIn(stranger, w.deps))).toBe('NOT_AUTHORIZED');
    expect(await codeOf(beforeSignIn(event({ email: '' }), w.deps))).toBe('NOT_AUTHORIZED');
  });
  it('[R-SEC-003] rejects a person with no active membership or removed status', async () => {
    person(w, 'orgA', 'idle', 'idle@a.test');
    const idle = event({
      email: 'idle@a.test',
      subject: { kind: 'eppn', value: 'idle@alpha.test' },
    });
    expect(await codeOf(beforeSignIn(idle, w.deps))).toBe('NOT_AUTHORIZED');
    w.store.seed('orgs/orgA/units/u1/memberships/idle', { roles: ['worker'], active: false });
    expect(await codeOf(beforeSignIn(idle, w.deps))).toBe('NOT_AUTHORIZED');
    w.store.seed('orgs/orgA/units/u1/memberships/idle', { roles: ['worker'], active: true });
    expect(await codeOf(beforeSignIn(idle, w.deps))).toBe('OK');
    person(w, 'orgA', 'idle', 'idle@a.test', { status: 'removed' });
    expect(await codeOf(beforeSignIn(idle, w.deps))).toBe('NOT_AUTHORIZED');
  });
  it('[R-SEC-003] lets an organization admin sign in with no unit membership', async () => {
    const admin = event({
      email: 'oadmin@a.test',
      subject: { kind: 'persistent_name_id', value: 'n-1' },
    });
    const out = await beforeSignIn(admin, w.deps);
    expect(out.claims).toEqual({ orgId: 'orgA', pid: 'padmin', oa: true, u: {} });
  });
});
