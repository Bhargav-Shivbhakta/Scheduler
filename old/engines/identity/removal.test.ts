import { beforeEach, describe, expect, it } from 'vitest';
import { releaseOnRemoval } from './removal';
import { makeWorld, member, seedWorld, T0, type World } from './testing.fakes';
import type { Ctx } from './types';

let w: World;
const admin: Ctx = { orgId: 'orgA', pid: 'pu1', oa: false, units: { u1: ['unit_admin'] } };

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

/** Mirrors `membership.changed` in the Audit event catalog (apps/functions checks them together). */
const MEMBERSHIP_FIELDS = ['active', 'orgId', 'personId', 'previousRoles', 'roles', 'unitId'];

describe('releaseOnRemoval', () => {
  it('[R-ACC-011] closes the last membership and emits membership.changed and person.removed', async () => {
    const out = await w.run((d) => releaseOnRemoval(admin, 'orgs/orgA/units/u1', 'pw1', d));
    expect(out.value).toEqual({ removed: true, personRemoved: true });
    expect(out.events.map((e) => e.type)).toEqual(['membership.changed', 'person.removed']);
    expect(out.events[0]?.payload).toMatchObject({ unitId: 'u1', personId: 'pw1', active: false });
    // The payload carries the roles the person held, so consumers can tell a real loss (T-58).
    expect(out.events[0]?.payload).toMatchObject({ previousRoles: ['worker'], roles: [] });
    expect(Object.keys(out.events[0]?.payload ?? {}).sort()).toEqual(MEMBERSHIP_FIELDS);
    expect(Object.keys(out.events[1]?.payload ?? {}).sort()).toEqual([
      'orgId',
      'personId',
      'unitId',
    ]);
    expect(out.audit[0]).toMatchObject({ action: 'roster.remove', actorId: 'pu1' });
    expect(await w.store.get('orgs/orgA/units/u1/memberships/pw1')).toMatchObject({
      active: false,
      orgId: 'orgA',
      personId: 'pw1', // [R-HRS-051] closing a membership keeps the lookup fields
    });
    expect(await w.store.get('orgs/orgA/people/pw1')).toMatchObject({
      status: 'removed',
      tokensValidAfter: new Date(T0),
    });
  });
  it('[R-ACC-012] a rolled-back removal revokes nothing and the revoke runs only after the commit', async () => {
    const base = await w.store.get<object>('orgs/orgA/people/pw1');
    w.store.seed('orgs/orgA/people/pw1', { ...base, authUid: 'uid-pw1' });
    await expect(
      w.run(async (d) => {
        await releaseOnRemoval(admin, 'orgs/orgA/units/u1', 'pw1', d);
        expect(w.auth.revokeCalls).toEqual([]);
        throw new Error('later step failed');
      }),
    ).rejects.toThrow();
    expect(w.auth.revokeCalls).toEqual([]);
    expect(await w.store.get('orgs/orgA/units/u1/memberships/pw1')).toMatchObject({ active: true });
  });
});

describe('releaseOnRemoval (2)', () => {
  it('[R-ACC-012] revokes refresh tokens of a signed-in person', async () => {
    const base = await w.store.get<object>('orgs/orgA/people/pw1');
    w.store.seed('orgs/orgA/people/pw1', { ...base, authUid: 'uid-pw1' });
    await w.run((d) => releaseOnRemoval(admin, 'orgs/orgA/units/u1', 'pw1', d));
    expect(w.auth.revokeCalls).toEqual(['uid-pw1']);
  });
  it('[R-ACC-011] keeps the person when another unit membership is active, but still emits and invalidates tokens', async () => {
    member(w, 'orgA', 'u2', 'pw1', ['worker']);
    const out = await w.run((d) => releaseOnRemoval(admin, 'orgs/orgA/units/u1', 'pw1', d));
    expect(out.value).toEqual({ removed: true, personRemoved: false });
    expect(out.events.map((e) => e.type)).toEqual(['membership.changed']);
    expect(await w.store.get('orgs/orgA/people/pw1')).toMatchObject({
      status: 'active',
      tokensValidAfter: new Date(T0),
    });
    expect(await w.store.get('orgs/orgA/units/u2/memberships/pw1')).toMatchObject({ active: true });
  });
});

describe('releaseOnRemoval (2)', () => {
  it('[R-ACC-011] does not remove an organization admin from the organization', async () => {
    member(w, 'orgA', 'u1', 'padmin', ['host']);
    const out = await w.run((d) => releaseOnRemoval(admin, 'orgs/orgA/units/u1', 'padmin', d));
    expect(out.value.personRemoved).toBe(false);
  });
  it('[R-ACC-011] is a no-op for someone with no active membership', async () => {
    const out = await w.run((d) => releaseOnRemoval(admin, 'orgs/orgA/units/u1', 'nobody', d));
    expect(out).toEqual({ value: { removed: false, personRemoved: false }, audit: [], events: [] });
    const twice = await w.run((d) => releaseOnRemoval(admin, 'orgs/orgA/units/u1', 'pw1', d));
    const again = await w.run((d) => releaseOnRemoval(admin, 'orgs/orgA/units/u1', 'pw1', d));
    expect(twice.value.removed).toBe(true);
    expect(again.events).toEqual([]);
  });
  it('[R-ACC-011] requires unit_admin of that unit and a valid person ID', async () => {
    const worker: Ctx = { ...admin, units: { u1: ['worker'] } };
    expect(await codeOf(releaseOnRemoval(worker, 'orgs/orgA/units/u1', 'pw1', w.deps))).toBe(
      'NOT_AUTHORIZED',
    );
    expect(await codeOf(releaseOnRemoval(admin, 'orgs/orgA/units/u2', 'pw1', w.deps))).toBe(
      'NOT_AUTHORIZED',
    );
    expect(await codeOf(releaseOnRemoval(admin, 'orgs/orgA/units/u1', '../x', w.deps))).toBe(
      'INVALID_INPUT',
    );
  });
});

it('[R-ACC-016] releaseOnRemoval emits person.removed with orgId and personId only for the last membership', async () => {
  member(w, 'orgA', 'u2', 'pw1', ['worker']);
  const first = await w.run((d) => releaseOnRemoval(admin, 'orgs/orgA/units/u1', 'pw1', d));
  expect(first.events.map((e) => e.type)).toEqual(['membership.changed']);
  const u2: Ctx = { ...admin, units: { u2: ['unit_admin'] } };
  const last = await w.run((d) => releaseOnRemoval(u2, 'orgs/orgA/units/u2', 'pw1', d));
  expect(last.events[1]?.payload).toMatchObject({ orgId: 'orgA', personId: 'pw1' });
});
