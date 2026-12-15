import { beforeEach, describe, expect, it } from 'vitest';
import { adminsAppoint, callableCode, signIn, unitsCreate } from './identity-handlers';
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
const auditDocs = () => [...rt.docs.keys()].filter((k) => k.includes('/audit/'));

describe('units.create', () => {
  it('[R-ACC-003] an organization admin creates a unit and its audit entry is written in the same transaction', async () => {
    const out = await unitsCreate('tA', { name: 'Physics' }, rt);
    expect(rt.docs.get(out.unitPath)).toMatchObject({ name: 'Physics' });
    expect(auditDocs()).toHaveLength(1);
  });

  it('[R-ACC-003] [R-SEC-013] a worker, a signed-out caller and an invalid token are denied', async () => {
    expect(await codeOf(unitsCreate('tW', { name: 'X' }, rt))).toBe('permission-denied');
    expect(await codeOf(unitsCreate(undefined, { name: 'X' }, rt))).toBe('permission-denied');
    expect(await codeOf(unitsCreate('nope', { name: 'X' }, rt))).toBe('permission-denied');
    expect(auditDocs()).toHaveLength(0);
  });

  it('[R-SEC-013] a revoked session is denied even though the token verifies without revocation', async () => {
    rt.revokedUids.add('uid-adminA');
    expect(await codeOf(unitsCreate('tA', { name: 'X' }, rt))).toBe('permission-denied');
  });

  it('[R-SEC-013] the unit is created in the caller organization only', async () => {
    const out = await unitsCreate('tB', { name: 'B unit' }, rt);
    expect(out.unitPath.startsWith('orgs/orgB/units/')).toBe(true);
  });

  it('[R-SEC-014] rejects unknown fields and wrong types with a plain invalid-argument error', async () => {
    expect(await codeOf(unitsCreate('tA', { name: 'X', orgId: 'orgB' }, rt))).toBe(
      'invalid-argument',
    );
    expect(await codeOf(unitsCreate('tA', { name: 5 }, rt))).toBe('invalid-argument');
    expect(await codeOf(unitsCreate('tA', null, rt))).toBe('invalid-argument');
    expect(await codeOf(unitsCreate('tA', ['x'], rt))).toBe('invalid-argument');
  });
});

describe('admins.appoint', () => {
  it('[R-ACC-003] appoints a unit admin, with a domain event and an audit entry', async () => {
    await adminsAppoint('tA', { unitPath: 'orgs/orgA/units/u1', personId: 'workerA' }, rt);
    expect(rt.docs.get('orgs/orgA/units/u1/memberships/workerA')).toMatchObject({
      roles: ['worker', 'unit_admin'],
    });
    expect([...rt.docs.keys()].filter((k) => k.includes('/domainEvents/'))).toHaveLength(1);
    expect(auditDocs()).toHaveLength(1);
  });

  it('[R-SEC-013] [R-SEC-024] another organization admin and a worker are denied', async () => {
    const input = { unitPath: 'orgs/orgA/units/u1', personId: 'workerA' };
    expect(await codeOf(adminsAppoint('tB', input, rt))).toBe('permission-denied');
    expect(await codeOf(adminsAppoint('tW', input, rt))).toBe('permission-denied');
    expect(rt.docs.get('orgs/orgA/units/u1/memberships/workerA')).toMatchObject({
      roles: ['worker'],
    });
  });

  it('[R-SEC-014] rejects bad paths and extra fields', async () => {
    const bad = { unitPath: 'orgs/orgA/units/../x', personId: 'workerA' };
    expect(await codeOf(adminsAppoint('tA', bad, rt))).toBe('invalid-argument');
    expect(
      await codeOf(
        adminsAppoint('tA', { unitPath: 'orgs/orgA/units/u1', personId: 'workerA', role: 'x' }, rt),
      ),
    ).toBe('invalid-argument');
  });
});

describe('sign-in handler and mapping', () => {
  const raw = {
    tenantId: 'tenant-a',
    uid: 'uid-w',
    email: 'worker@a.test',
    providerUid: 'nameid-1',
  };

  it('[R-SEC-002] [R-SEC-003] allows a rostered person and denies an unknown one', async () => {
    const ok = await signIn(toSignInEvent(raw), rt);
    expect(ok.claims).toEqual({ orgId: 'orgA', pid: 'workerA', oa: false, u: { u1: 4 } });
    const stranger = toSignInEvent({ ...raw, email: 'x@a.test', providerUid: 'nameid-2' });
    expect(await codeOf(signIn(stranger, rt))).toBe('permission-denied');
  });

  it('[R-SEC-004] prefers eduPersonPrincipalName over the provider ID and never uses email as the subject', () => {
    expect(toSignInEvent(raw).subject).toEqual({ kind: 'persistent_name_id', value: 'nameid-1' });
    const withEppn = toSignInEvent({
      ...raw,
      attributes: { eduPersonPrincipalName: 'w@alpha.test' },
    });
    expect(withEppn.subject).toEqual({ kind: 'eppn', value: 'w@alpha.test' });
    expect(toSignInEvent({ uid: 'u' }).subject.value).toBe('');
  });

  it('[R-SEC-014] untyped errors become a generic internal error without details', () => {
    expect(callableCode(new Error('secret token abc'))).toEqual({
      code: 'internal',
      message: 'Something went wrong. Try again.',
    });
  });
});
