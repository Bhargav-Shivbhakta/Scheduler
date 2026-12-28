import { describe, expect, it } from 'vitest';
import { requireHostOf, requireRole } from './guards';
import type { Ctx } from './types';

const ctx: Ctx = {
  orgId: 'orgA',
  pid: 'p1',
  oa: false,
  units: { u1: ['unit_admin'], u2: ['host', 'worker'] },
};
const orgAdmin: Ctx = { orgId: 'orgA', pid: 'p9', oa: true, units: {} };

const code = (fn: () => void) => {
  try {
    fn();
  } catch (e) {
    return (e as { code?: string }).code;
  }
  return 'OK';
};

describe('requireRole', () => {
  it('[R-SEC-013] allows a role held in the same org and unit', () => {
    expect(code(() => requireRole(ctx, 'orgs/orgA/units/u1', 'unit_admin'))).toBe('OK');
    expect(code(() => requireRole(ctx, 'orgs/orgA/units/u2/events/e1', 'host'))).toBe('OK');
  });

  it('[R-SEC-013] rejects another organization before looking at roles', () => {
    expect(code(() => requireRole(ctx, 'orgs/orgB/units/u1', 'unit_admin'))).toBe('NOT_AUTHORIZED');
  });

  it('[R-SEC-013] [R-ACC-004] rejects a unit the caller holds no role in', () => {
    expect(code(() => requireRole(ctx, 'orgs/orgA/units/u3', 'unit_admin'))).toBe('NOT_AUTHORIZED');
  });

  it('[R-ACC-004] rejects a role the caller does not hold in that unit', () => {
    expect(code(() => requireRole(ctx, 'orgs/orgA/units/u2', 'unit_admin'))).toBe('NOT_AUTHORIZED');
    expect(code(() => requireRole(ctx, 'orgs/orgA/units/u1', 'worker'))).toBe('NOT_AUTHORIZED');
  });

  it('[R-SEC-013] org_admin needs the flag and the same organization', () => {
    expect(code(() => requireRole(orgAdmin, 'orgs/orgA', 'org_admin'))).toBe('OK');
    expect(code(() => requireRole(orgAdmin, 'orgs/orgB', 'org_admin'))).toBe('NOT_AUTHORIZED');
    expect(code(() => requireRole(ctx, 'orgs/orgA', 'org_admin'))).toBe('NOT_AUTHORIZED');
  });

  it('[R-ACC-003] org admins do not hold unit roles by being org admins', () => {
    expect(code(() => requireRole(orgAdmin, 'orgs/orgA/units/u1', 'unit_admin'))).toBe(
      'NOT_AUTHORIZED',
    );
  });

  it('[R-SEC-013] rejects malformed and traversal paths as INVALID_INPUT', () => {
    expect(code(() => requireRole(ctx, 'orgs/orgA/units/u1/../../orgB', 'unit_admin'))).toBe(
      'INVALID_INPUT',
    );
    expect(code(() => requireRole(ctx, 'units/u1', 'unit_admin'))).toBe('INVALID_INPUT');
    expect(code(() => requireRole(ctx, 'orgs/orgA/units/u1/a b', 'unit_admin'))).toBe(
      'INVALID_INPUT',
    );
    expect(code(() => requireRole(ctx, 'orgs/orgA/extra', 'org_admin'))).toBe('INVALID_INPUT');
  });
});

describe('requireHostOf', () => {
  const event = (hostIds: string[], path = 'orgs/orgA/units/u2/events/e1') => ({ path, hostIds });

  it('[R-ACC-007] allows a host listed on the event', () => {
    expect(code(() => requireHostOf(ctx, event(['p1', 'p5'])))).toBe('OK');
  });

  it('[R-ACC-008] rejects a host of the same unit who is not on the event', () => {
    expect(code(() => requireHostOf(ctx, event(['p5'])))).toBe('NOT_AUTHORIZED');
  });

  it('[R-ACC-007] rejects an event in another unit or organization', () => {
    expect(code(() => requireHostOf(ctx, event(['p1'], 'orgs/orgA/units/u1/events/e1')))).toBe(
      'NOT_AUTHORIZED',
    );
    expect(code(() => requireHostOf(ctx, event(['p1'], 'orgs/orgB/units/u2/events/e1')))).toBe(
      'NOT_AUTHORIZED',
    );
  });
});
