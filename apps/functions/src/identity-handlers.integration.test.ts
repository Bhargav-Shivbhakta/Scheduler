import { beforeEach, describe, expect, it } from 'vitest';
import {
  adminsAppoint,
  callableCode,
  orgAdminsGrant,
  orgAdminsRevoke,
  orgsActivate,
  unitsCreate,
} from './identity-handlers';
import { MemoryRuntime, seedRuntime } from './memory-runtime.fakes';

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

describe('platform-owner callables', () => {
  const act = { orgId: 'orgC', agreementSignedAt: '2026-01-02', hecvatRef: 'HECVAT-1' };

  it('[R-PRV-017] orgs.activate works for the platform owner only and is audited in the organization', async () => {
    await orgsActivate('tOwner', act, rt);
    expect(rt.docs.get('orgs/orgC')).toMatchObject({ status: 'active' });
    expect([...rt.docs.keys()].some((k) => k.startsWith('orgs/orgC/audit/'))).toBe(true);
    for (const token of ['tA', 'tW', 'tB', undefined]) {
      expect(await codeOf(orgsActivate(token, act, rt))).toBe('permission-denied');
    }
  });

  it('[R-PRV-017] orgs.activate refuses without the agreement date or HECVAT reference', async () => {
    expect(await codeOf(orgsActivate('tOwner', { orgId: 'orgC', hecvatRef: 'x' }, rt))).toBe(
      'invalid-argument',
    );
    expect(await codeOf(orgsActivate('tOwner', { ...act, extra: 1 }, rt))).toBe('invalid-argument');
    expect(rt.docs.get('orgs/orgC')).toMatchObject({ status: 'pending' });
  });

  it('[R-ACC-003] orgAdmins.grant and revoke are platform-owner only, audited, and revoke tokens', async () => {
    const input = { orgId: 'orgA', personId: 'workerA' };
    expect(await codeOf(orgAdminsGrant('tA', input, rt))).toBe('permission-denied');
    await orgAdminsGrant('tOwner', input, rt);
    expect(rt.docs.get('orgs/orgA/people/workerA')).toMatchObject({ orgAdmin: true });
    expect(rt.revokedUids.has('uid-workerA')).toBe(true);
    await orgAdminsRevoke('tOwner', input, rt);
    expect(rt.docs.get('orgs/orgA/people/workerA')).toMatchObject({ orgAdmin: false });
    expect([...rt.docs.keys()].filter((k) => k.startsWith('orgs/orgA/audit/'))).toHaveLength(2);
    expect(await codeOf(orgAdminsRevoke('tW', input, rt))).toBe('permission-denied');
  });
});

describe('admin multi-factor and session errors', () => {
  it('[R-SEC-006] an org admin without a second factor gets failed-precondition with an app code', async () => {
    try {
      await unitsCreate('tAnoMfa', { name: 'X' }, rt);
    } catch (e) {
      expect(callableCode(e)).toMatchObject({
        code: 'failed-precondition',
        appCode: 'MFA_REQUIRED',
      });
      return;
    }
    throw new Error('expected a failure');
  });

  it('[R-SEC-007] an expired session maps to unauthenticated', async () => {
    const person = rt.docs.get('orgs/orgA/people/adminA') as object;
    rt.put('orgs/orgA/people/adminA', {
      ...person,
      lastActiveAt: new Date('2026-01-04T00:00:00Z'),
    });
    try {
      await unitsCreate('tA', { name: 'X' }, rt);
    } catch (e) {
      expect(callableCode(e)).toMatchObject({
        code: 'unauthenticated',
        appCode: 'SESSION_EXPIRED',
      });
      return;
    }
    throw new Error('expected a failure');
  });
});
