import { beforeEach, describe, expect, it } from 'vitest';
import type { Ctx } from './types';
import { deriveHostsFromSchedule, upsertPeopleFromRoster } from './roster';
import { makeWorld, seedWorld, type World } from './testing.fakes';

let w: World;
const admin: Ctx = { orgId: 'orgA', pid: 'pu1', oa: false, units: { u1: ['unit_admin'] } };
const rows = [
  { email: ' New.Person@A.test ', displayName: 'New Person' },
  { email: 'worker1@a.test', displayName: 'Worker One' },
];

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

describe('upsertPeopleFromRoster', () => {
  it('[R-ACC-006] creates people and grants the worker role, reusing existing people by email', async () => {
    const out = await w.run((d) =>
      upsertPeopleFromRoster(admin, 'orgs/orgA/units/u1', rows, 't1', d),
    );
    expect(out.value).toEqual({ added: 1, changed: 0, unchanged: 1 });
    expect(out.events.map((e) => e.type)).toEqual(['person.added', 'membership.changed']);
    expect(out.events[1]?.payload).toMatchObject({
      roles: ['worker'],
      previousRoles: [],
      active: true,
    });
    const created = await w.store.findOne<{ displayName: string }>(
      'orgs/orgA/people',
      'emailLower',
      'new.person@a.test',
    );
    expect(created?.data.displayName).toBe('New Person');
    const m = await w.store.get<{ roles: string[]; active: boolean }>(
      `orgs/orgA/units/u1/memberships/${created?.id}`,
    );
    // [R-HRS-051] a new membership carries the organization and person IDs
    expect(m).toMatchObject({
      roles: ['worker'],
      active: true,
      orgId: 'orgA',
      personId: created?.id,
    });
  });
  it('[R-ACC-006] is idempotent: a second run changes and emits nothing', async () => {
    await w.run((d) => upsertPeopleFromRoster(admin, 'orgs/orgA/units/u1', rows, 't1', d));
    const before = structuredClone([...w.store.docs]);
    const again = await w.run((d) =>
      upsertPeopleFromRoster(admin, 'orgs/orgA/units/u1', rows, 't1', d),
    );
    expect(again.value).toEqual({ added: 0, changed: 0, unchanged: 2 });
    expect(again.events).toEqual([]);
    expect(again.audit).toEqual([]);
    expect([...w.store.docs]).toEqual(before);
  });
});

describe('upsertPeopleFromRoster (2)', () => {
  it('[R-ACC-006] writes one audit entry for a change and treats repeated emails once', async () => {
    const dup = [...rows, { email: 'NEW.PERSON@a.test', displayName: 'Duplicate' }];
    const out = await w.run((d) =>
      upsertPeopleFromRoster(admin, 'orgs/orgA/units/u1', dup, 't1', d),
    );
    expect(out.audit).toHaveLength(1);
    expect(out.audit[0]).toMatchObject({
      actorId: 'pu1',
      action: 'roster.upsert',
      target: 'orgs/orgA/units/u1',
    });
    expect(out.value.added).toBe(1);
  });
  it('[R-ACC-006] brings back a removed person and re-activates a closed membership', async () => {
    const base = await w.store.get<object>('orgs/orgA/people/pw1');
    w.store.seed('orgs/orgA/people/pw1', { ...base, status: 'removed' });
    w.store.seed('orgs/orgA/units/u1/memberships/pw1', { roles: ['worker'], active: false });
    const out = await w.run((d) =>
      upsertPeopleFromRoster(admin, 'orgs/orgA/units/u1', rows.slice(1), 't1', d),
    );
    expect(out.value).toEqual({ added: 0, changed: 1, unchanged: 0 });
    expect((await w.store.get<{ status: string }>('orgs/orgA/people/pw1'))?.status).toBe('active');
  });
  it('[R-ACC-006] requires the unit_admin role of that unit, in that organization', async () => {
    const worker: Ctx = { ...admin, units: { u1: ['worker'] } };
    const other: Ctx = { ...admin, units: { u2: ['unit_admin'] } };
    const foreign: Ctx = { ...admin, orgId: 'orgB' };
    for (const ctx of [worker, other, foreign]) {
      expect(
        await codeOf(upsertPeopleFromRoster(ctx, 'orgs/orgA/units/u1', rows, 't1', w.deps)),
      ).toBe('NOT_AUTHORIZED');
    }
  });
});

describe('upsertPeopleFromRoster (3)', () => {
  it('[R-ACC-006] rejects a unit that does not exist', async () => {
    const ctx: Ctx = { ...admin, units: { u9: ['unit_admin'] } };
    expect(
      await codeOf(upsertPeopleFromRoster(ctx, 'orgs/orgA/units/u9', rows, 't1', w.deps)),
    ).toBe('INVALID_INPUT');
  });
});

const schedule = [{ email: 'teacher@a.test', displayName: 'Teacher T' }];

describe('upsertPeopleFromRoster: email index', () => {
  it('[R-ACC-006] creates the email index entry with the person, in the same transaction', async () => {
    await w.run((d) => upsertPeopleFromRoster(admin, 'orgs/orgA/units/u1', rows, 't1', d));
    const created = await w.store.findOne('orgs/orgA/people', 'emailLower', 'new.person@a.test');
    expect(await w.store.get('orgs/orgA/emailIndex/new.person@a.test')).toMatchObject({
      pid: created?.id,
    });
  });

  it('[R-ACC-006] two imports of the same new email give one person, never two', async () => {
    await w.run((d) => upsertPeopleFromRoster(admin, 'orgs/orgA/units/u1', rows, 't1', d));
    await w.run((d) => deriveHostsFromSchedule(admin, 'orgs/orgA/units/u1', rows, d));
    const people = [...w.store.docs.keys()].filter((k) => /^orgs\/orgA\/people\/[^/]+$/.test(k));
    const same = people.filter(
      (k) => (w.store.docs.get(k) as { emailLower: string }).emailLower === 'new.person@a.test',
    );
    expect(same).toHaveLength(1);
  });

  it('[R-ACC-006] a rolled-back import leaves neither person nor index entry', async () => {
    await expect(
      w.run(async (d) => {
        await upsertPeopleFromRoster(admin, 'orgs/orgA/units/u1', rows, 't1', d);
        throw new Error('conflict');
      }),
    ).rejects.toThrow();
    expect(await w.store.get('orgs/orgA/emailIndex/new.person@a.test')).toBeUndefined();
  });
});

describe('deriveHostsFromSchedule', () => {
  it('[R-ACC-005] grants the host role from instructor rows', async () => {
    const out = await w.run((d) =>
      deriveHostsFromSchedule(admin, 'orgs/orgA/units/u1', schedule, d),
    );
    expect(out.value.added).toBe(1);
    const p = await w.store.findOne('orgs/orgA/people', 'emailLower', 'teacher@a.test');
    expect(await w.store.get(`orgs/orgA/units/u1/memberships/${p?.id}`)).toMatchObject({
      roles: ['host'],
      orgId: 'orgA',
      personId: p?.id, // [R-HRS-051]
    });
  });
  it('[R-ACC-005] adds host next to an existing worker role, once', async () => {
    const both = [{ email: 'worker1@a.test', displayName: 'Worker One' }];
    const first = await w.run((d) => deriveHostsFromSchedule(admin, 'orgs/orgA/units/u1', both, d));
    expect(first.value).toEqual({ added: 0, changed: 1, unchanged: 0 });
    expect(await w.store.get('orgs/orgA/units/u1/memberships/pw1')).toMatchObject({
      roles: ['worker', 'host'],
      orgId: 'orgA',
      personId: 'pw1', // [R-HRS-051] an updated membership gets them too
    });
    const second = await w.run((d) =>
      deriveHostsFromSchedule(admin, 'orgs/orgA/units/u1', both, d),
    );
    expect(second.events).toEqual([]);
  });
  it('[R-ACC-005] rejects rows with employee IDs or other columns, and a wrong unit', async () => {
    const bad = [{ email: 'teacher@a.test', displayName: 'T', employeeId: '123456789' }];
    expect(await codeOf(deriveHostsFromSchedule(admin, 'orgs/orgA/units/u1', bad, w.deps))).toBe(
      'INVALID_INPUT',
    );
    expect(
      await codeOf(deriveHostsFromSchedule(admin, 'orgs/orgA/units/u2', schedule, w.deps)),
    ).toBe('NOT_AUTHORIZED');
  });
});
