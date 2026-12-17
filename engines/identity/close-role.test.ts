import { beforeEach, expect, it } from 'vitest';
import { closeMembership } from './close-role';
import { makeWorld, member, seedWorld } from './testing.fakes';
import type { World } from './testing.fakes';
import type { Ctx } from './types';

let w: World;
const U1 = 'orgs/orgA/units/u1';
const admin: Ctx = { orgId: 'orgA', pid: 'pu1', oa: false, units: { u1: ['unit_admin'] } };
const worker = { role: 'worker', termId: 't1' } as const;

const codeOf = async (p: Promise<unknown>): Promise<string> =>
  p.then(
    () => 'OK',
    (e: { code?: string }) => e.code ?? 'UNTYPED',
  );

beforeEach(() => {
  w = makeWorld();
  seedWorld(w);
});

it('closes the membership and the person when worker was the only role, and records the term', async () => {
  const out = await w.run((d) => closeMembership(admin, U1, 'pw1', worker, d));
  expect(out.value).toEqual({ removed: true, personRemoved: true, rolesLeft: [] });
  expect(out.events.map((e) => e.type)).toEqual(['membership.changed', 'person.removed']);
  expect(out.events[0]?.payload).toMatchObject({ termId: 't1', roles: [], active: false });
  expect(out.audit[0]).toMatchObject({ action: 'roster.removeRole', after: { termId: 't1' } });
  expect(await w.store.get(`${U1}/memberships/pw1`)).toMatchObject({ active: false });
});

it('takes only the worker role from a person who also hosts, keeping the membership open', async () => {
  member(w, 'orgA', 'u1', 'pw1', ['worker', 'host']);
  const out = await w.run((d) => closeMembership(admin, U1, 'pw1', worker, d));
  expect(out.value).toEqual({ removed: true, personRemoved: false, rolesLeft: ['host'] });
  expect(out.events.map((e) => e.type)).toEqual(['membership.changed']);
  expect(out.events[0]?.payload).toMatchObject({ roles: ['host'], active: true });
  expect(await w.store.get(`${U1}/memberships/pw1`)).toMatchObject({
    active: true,
    roles: ['host'],
    updatedBy: 'pu1',
  });
});

it('revokes sessions only after the commit, for a partial role change too', async () => {
  member(w, 'orgA', 'u1', 'pw1', ['worker', 'host']);
  const base = await w.store.get<object>('orgs/orgA/people/pw1');
  w.store.seed('orgs/orgA/people/pw1', { ...base, authUid: 'uid-pw1' });
  await w.run(async (d) => {
    await closeMembership(admin, U1, 'pw1', worker, d);
    expect(w.auth.revokeCalls).toEqual([]);
  });
  expect(w.auth.revokeCalls).toEqual(['uid-pw1']);
});

it('does nothing for a missing person, an inactive membership or a role the person lacks', async () => {
  const none = { value: { removed: false, personRemoved: false }, audit: [], events: [] };
  for (const [pid, scope] of [
    ['nobody', worker],
    ['pu1', worker],
    ['pw1', { role: 'host', termId: 't1' } as const],
  ] as const) {
    const out = await w.run((d) => closeMembership(admin, U1, pid, scope, d));
    expect(out).toMatchObject({ audit: [], events: [], value: none.value });
  }
  member(w, 'orgA', 'u1', 'pw1', ['worker']);
  w.store.seed(`${U1}/memberships/pw1`, {
    ...(await w.store.get<object>(`${U1}/memberships/pw1`)),
    active: false,
  });
  const gone = await w.run((d) => closeMembership(admin, U1, 'pw1', worker, d));
  expect(gone.value.removed).toBe(false);
  expect(await w.store.get(`${U1}/memberships/pu1`)).toMatchObject({ roles: ['unit_admin'] });
});

it('never closes an admin role, and rejects a bad scope or ID', async () => {
  const call = (pid: string, scope: unknown) =>
    w.run((d) => closeMembership(admin, U1, pid, scope as never, d));
  expect(await codeOf(call('pu1', { role: 'unit_admin', termId: 't1' }))).toBe('INVALID_INPUT');
  expect(await codeOf(call('pw1', { role: 'worker', termId: '../x' }))).toBe('INVALID_INPUT');
  expect(await codeOf(call('pw1', undefined))).toBe('INVALID_INPUT');
  expect(await codeOf(call('../x', worker))).toBe('INVALID_INPUT');
});

it('needs a unit admin of that unit', async () => {
  const host: Ctx = { ...admin, units: { u1: ['host'] } };
  const other: Ctx = { ...admin, units: { u2: ['unit_admin'] } };
  for (const ctx of [host, other])
    expect(await codeOf(w.run((d) => closeMembership(ctx, U1, 'pw1', worker, d)))).toBe(
      'NOT_AUTHORIZED',
    );
});

it('[R-ACC-016] person.removed carries orgPath and personId when the last membership closes, and not while another is open', async () => {
  member(w, 'orgA', 'u2', 'pw1', ['worker']);
  const first = await w.run((d) => closeMembership(admin, U1, 'pw1', worker, d));
  expect(first.events.map((e) => e.type)).toEqual(['membership.changed']);
  const u2: Ctx = { ...admin, units: { u2: ['unit_admin'] } };
  const last = await w.run((d) => closeMembership(u2, 'orgs/orgA/units/u2', 'pw1', worker, d));
  expect(last.events.map((e) => e.type)).toEqual(['membership.changed', 'person.removed']);
  expect(last.events[1]?.payload).toMatchObject({ orgPath: 'orgs/orgA', personId: 'pw1' });
});
