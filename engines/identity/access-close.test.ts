import { beforeEach, describe, expect, it } from 'vitest';
import { addTemporary } from './access-temp';
import { closeExpiredWorker } from './access-close';
import { extendAccess } from './access-manage';
import { upsertPeopleFromRoster } from './roster';
import type { World } from './testing.fakes';
import { ADD, UNIT, accessWorld, admin, codeOf, setClock, TERM } from './access.testing.fakes';
import type { MembershipDoc, PersonDoc } from './types';

let w: World;
let pid: string;
let path: string;
const END = '2026-03-02T08:00:00.000Z';

beforeEach(async () => {
  w = accessWorld();
  const out = await w.run((d) => addTemporary(admin, UNIT, ADD, TERM, d));
  pid = out.value.personId;
  path = out.value.membershipPath;
  w.store.seed(`orgs/orgA/people/${pid}`, {
    ...(await w.store.get<PersonDoc>(`orgs/orgA/people/${pid}`)),
    authUid: 'uid-temp',
  });
});

describe('closeExpiredWorker (1/3)', () => {
  it('[R-ACC-035] does nothing one millisecond before the end', async () => {
    setClock(w, END);
    w.tick(-1);
    const out = await w.run((d) => closeExpiredWorker(UNIT, pid, d));
    expect(out.value).toEqual({ closed: false, why: 'not_due' });
    expect((await w.store.get<MembershipDoc>(path))?.active).toBe(true);
  });

  it('[R-ACC-035] closes at the exact end: previousRoles on the event, person.removed for the last membership, tokens revoked', async () => {
    setClock(w, END);
    const out = await w.run((d) => closeExpiredWorker(UNIT, pid, d));
    expect(out.value).toMatchObject({ closed: true, termId: 'access' });
    expect(out.events.map((e) => e.type)).toEqual(['membership.changed', 'person.removed']);
    expect(out.events[0]?.payload).toMatchObject({
      roles: [],
      previousRoles: ['worker'],
      reason: 'access_ended',
      active: false,
    });
    expect(out.audit[0]).toMatchObject({ action: 'access.ended', actorId: 'system' });
    expect(w.auth.revokeCalls).toEqual(['uid-temp']);
    expect((await w.store.get<PersonDoc>(`orgs/orgA/people/${pid}`))?.status).toBe('removed');
  });

  it('[R-ACC-036] keeps the membership with its window and a marker; nothing is deleted', async () => {
    setClock(w, END);
    await w.run((d) => closeExpiredWorker(UNIT, pid, d));
    const m = await w.store.get<MembershipDoc>(path);
    expect(m).toMatchObject({ active: false, endReason: 'access_ended', roles: ['worker'] });
    expect(m?.workerAccess?.endsAt).toBe(END);
    expect(m?.defaultGradingMinutesPerWeek).toBe(600);
    expect(await w.store.get(`orgs/orgA/people/${pid}`)).toBeDefined();
  });
});

describe('closeExpiredWorker (2/3)', () => {
  it('[R-ACC-035] a repeat does nothing twice', async () => {
    setClock(w, END);
    await w.run((d) => closeExpiredWorker(UNIT, pid, d));
    const again = await w.run((d) => closeExpiredWorker(UNIT, pid, d));
    expect(again.value).toEqual({ closed: false, why: 'not_open' });
    expect(again.events).toEqual([]);
  });

  it('[R-ACC-035] skips a membership that was extended after the job found it (re-reads inside the transaction)', async () => {
    await w.run((d) =>
      extendAccess(
        admin,
        UNIT,
        { personId: pid, newEndsOn: '2026-04-01', reason: 'more_work', version: 1 },
        TERM,
        d,
      ),
    );
    setClock(w, END);
    const out = await w.run((d) => closeExpiredWorker(UNIT, pid, d));
    expect(out.value).toEqual({ closed: false, why: 'not_due' });
  });

  it('[R-ACC-035] later roster end wins over a close that races it', async () => {
    w.store.seed('orgs/orgA/units/u1/terms/t2', { workerAccessEndsOn: '2026-08-01' });
    await w.run((d) =>
      upsertPeopleFromRoster(admin, UNIT, [{ email: ADD.email, displayName: 'T' }], 't2', d),
    );
    setClock(w, END);
    const out = await w.run((d) => closeExpiredWorker(UNIT, pid, d));
    expect(out.value).toEqual({ closed: false, why: 'not_due' });
  });
});

describe('closeExpiredWorker (3/3)', () => {
  it('[R-ACC-035] a person who still holds host keeps it and is not removed from the organization', async () => {
    const m = await w.store.get<MembershipDoc>(path);
    w.store.seed(path, { ...m, roles: ['host', 'worker'] });
    setClock(w, END);
    const out = await w.run((d) => closeExpiredWorker(UNIT, pid, d));
    expect(out.events.map((e) => e.type)).toEqual(['membership.changed']);
    expect(out.events[0]?.payload).toMatchObject({
      roles: ['host'],
      previousRoles: ['host', 'worker'],
    });
    expect(await w.store.get<MembershipDoc>(path)).toMatchObject({ active: true, roles: ['host'] });
    expect((await w.store.get<PersonDoc>(`orgs/orgA/people/${pid}`))?.status).toBe('active');
  });

  it('[R-ACC-035] a person with another open unit is not removed from the organization', async () => {
    w.store.seed('orgs/orgA/units/u2/memberships/' + pid, {
      orgId: 'orgA',
      personId: pid,
      roles: ['host'],
      active: true,
      createdAt: '',
      updatedAt: '',
      updatedBy: 's',
    });
    setClock(w, END);
    const out = await w.run((d) => closeExpiredWorker(UNIT, pid, d));
    expect(out.events.map((e) => e.type)).toEqual(['membership.changed']);
  });

  it('[R-ACC-035] an unreadable window fails closed and never closes anything silently', async () => {
    const m = await w.store.get<MembershipDoc>(path);
    w.store.seed(path, { ...m, workerAccess: { nonsense: true } });
    setClock(w, END);
    expect(await codeOf(w.run((d) => closeExpiredWorker(UNIT, pid, d)))).toBe('RECORD_INVALID');
  });
});
