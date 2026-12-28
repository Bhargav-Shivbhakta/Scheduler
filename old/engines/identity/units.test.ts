import { beforeEach, describe, expect, it } from 'vitest';
import { appointAdmin, createUnit } from './units';
import { makeWorld, seedWorld, type World } from './testing.fakes';
import type { Ctx } from './types';

let w: World;
const oa: Ctx = { orgId: 'orgA', pid: 'padmin', oa: true, units: {} };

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

describe('createUnit', () => {
  it('[R-ACC-003] lets an organization admin create a unit in its own organization', async () => {
    const out = await w.run((d) => createUnit(oa, { name: '  Computer Science ' }, d));
    expect(out.value.unitPath).toMatch(/^orgs\/orgA\/units\/id\d+$/);
    expect(await w.store.get(out.value.unitPath)).toMatchObject({
      name: 'Computer Science',
      status: 'active',
    });
    expect(out.audit[0]).toMatchObject({ action: 'unit.create', actorId: 'padmin' });
  });
  it('[R-ACC-003] rejects callers who are not organization admins', async () => {
    const unitAdmin: Ctx = { orgId: 'orgA', pid: 'pu1', oa: false, units: { u1: ['unit_admin'] } };
    expect(await codeOf(createUnit(unitAdmin, { name: 'X' }, w.deps))).toBe('NOT_AUTHORIZED');
  });
  it('[R-ACC-003] validates the name', async () => {
    for (const name of ['', '   ', 'x'.repeat(121), 5, undefined]) {
      expect(await codeOf(createUnit(oa, { name }, w.deps))).toBe('INVALID_INPUT');
    }
    expect(await codeOf(createUnit(oa, undefined as never, w.deps))).toBe('INVALID_INPUT');
  });
});

describe('appointAdmin', () => {
  it('[R-ACC-003] grants unit_admin, emits membership.changed and audits', async () => {
    const out = await w.run((d) => appointAdmin(oa, 'orgs/orgA/units/u2', 'pw1', d));
    expect(await w.store.get('orgs/orgA/units/u2/memberships/pw1')).toMatchObject({
      roles: ['unit_admin'],
      active: true,
      orgId: 'orgA',
      personId: 'pw1', // [R-HRS-051]
    });
    expect(out.events[0]).toMatchObject({ type: 'membership.changed' });
    expect(out.events[0]?.payload).toMatchObject({
      roles: ['unit_admin'],
      previousRoles: [],
      active: true,
    });
    expect(out.audit[0]).toMatchObject({ action: 'admin.appoint' });
  });
  it('[R-ACC-003] keeps existing roles and is idempotent', async () => {
    await w.run((d) => appointAdmin(oa, 'orgs/orgA/units/u1', 'pw1', d));
    expect(await w.store.get('orgs/orgA/units/u1/memberships/pw1')).toMatchObject({
      roles: ['worker', 'unit_admin'],
      orgId: 'orgA',
      personId: 'pw1', // [R-HRS-051]
    });
    const again = await w.run((d) => appointAdmin(oa, 'orgs/orgA/units/u1', 'pw1', d));
    expect(again.events).toEqual([]);
    expect(again.audit).toEqual([]);
  });
});

describe('appointAdmin (2)', () => {
  it('[R-ACC-003] rejects other callers, other organizations and bad input', async () => {
    const unitAdmin: Ctx = { orgId: 'orgA', pid: 'pu1', oa: false, units: { u1: ['unit_admin'] } };
    expect(await codeOf(appointAdmin(unitAdmin, 'orgs/orgA/units/u1', 'pw1', w.deps))).toBe(
      'NOT_AUTHORIZED',
    );
    expect(await codeOf(appointAdmin(oa, 'orgs/orgB/units/u1', 'pb1', w.deps))).toBe(
      'NOT_AUTHORIZED',
    );
    expect(await codeOf(appointAdmin(oa, 'orgs/orgA/units/u9', 'pw1', w.deps))).toBe(
      'INVALID_INPUT',
    );
    expect(await codeOf(appointAdmin(oa, 'orgs/orgA/units/u1', 'nobody', w.deps))).toBe(
      'INVALID_INPUT',
    );
    expect(await codeOf(appointAdmin(oa, 'orgs/orgA/units/u1', 12, w.deps))).toBe('INVALID_INPUT');
    expect(await codeOf(appointAdmin(oa, undefined, 'pw1', w.deps))).toBe('INVALID_INPUT');
  });
  it('[R-ACC-003] will not appoint a person of another organization', async () => {
    expect(await codeOf(appointAdmin(oa, 'orgs/orgA/units/u1', 'pb1', w.deps))).toBe(
      'INVALID_INPUT',
    );
  });
});
