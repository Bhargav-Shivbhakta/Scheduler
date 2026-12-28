import { beforeEach, describe, expect, it } from 'vitest';
import { applyTermEnd, setTermAccessEnd } from './access-term-admin';
import { upsertPeopleFromRoster } from './roster';
import { OPEN_WINDOW, type World } from './testing.fakes';
import { UNIT, accessWorld, admin, codeOf, errorOf, termAt } from './access.testing.fakes';
import type { MembershipDoc } from './types';

let w: World;
const rows = [{ email: 'new.worker@a.test', displayName: 'New Worker' }];
const limits = { termEndsOn: '2026-05-15', lastEventOn: '2026-05-14' };
const setEnd = (endsOn: string, l = limits, termId = 't1') =>
  w.run((d) => setTermAccessEnd(admin, UNIT, { termId, endsOn }, l, d));
const roster = (termId: string, ctx = admin) =>
  w.run((d) => upsertPeopleFromRoster(ctx, UNIT, rows, termId, d));
const memberOf = async (email: string) => {
  const p = await w.store.findOne('orgs/orgA/people', 'emailLower', email);
  return w.store.get<MembershipDoc>(`${UNIT}/memberships/${p?.id}`);
};

beforeEach(() => {
  w = accessWorld();
});

describe('roster commit and the term access end (1/3)', () => {
  it('[R-ACC-031] is refused with ACCESS_END_UNSET until the unit sets the end for the term', async () => {
    const e = await errorOf(roster('t9'));
    expect(e).toEqual({
      code: 'ACCESS_END_UNSET',
      message: 'Set the date worker access ends for this term before you commit the roster.',
    });
    expect(
      await w.store.findOne('orgs/orgA/people', 'emailLower', 'new.worker@a.test'),
    ).toBeUndefined();
  });

  it('[R-ACC-030] [R-ACC-031] a new worker starts at the commit time and ends at the end of the term end date', async () => {
    await roster('t1');
    expect((await memberOf('new.worker@a.test'))?.workerAccess).toEqual({
      startsAt: '2026-01-05T10:00:00.000Z',
      endsAt: '2026-05-22T07:00:00.000Z',
      kind: 'term',
      termIds: ['t1'],
      setBy: 'import',
      noticeSentFor: null,
    });
  });
});

describe('roster commit and the term access end (2/3)', () => {
  it('[R-ACC-031] Fall then Spring keeps the later end and both terms; the start stays', async () => {
    w.store.seed('orgs/orgA/units/u1/terms/fall', { workerAccessEndsOn: '2026-02-20' });
    w.store.seed('orgs/orgA/units/u1/terms/spring', { workerAccessEndsOn: '2026-05-21' });
    await roster('fall');
    const first = await memberOf('new.worker@a.test');
    w.tick(86_400_000);
    const out = await roster('spring');
    expect(out.value).toEqual({ added: 0, changed: 1, unchanged: 0 });
    expect(out.events).toEqual([]);
    const m = await memberOf('new.worker@a.test');
    expect(m?.workerAccess).toMatchObject({
      endsAt: '2026-05-22T07:00:00.000Z',
      termIds: ['fall', 'spring'],
    });
    expect(m?.workerAccess?.startsAt).toBe(first?.workerAccess?.startsAt);
    // an older term committed again never shortens the end
    await roster('fall');
    expect((await memberOf('new.worker@a.test'))?.workerAccess?.endsAt).toBe(
      '2026-05-22T07:00:00.000Z',
    );
  });

  it('[R-ACC-031] a term whose access end has already passed is refused for a new worker', async () => {
    w.store.seed('orgs/orgA/units/u1/terms/old', { workerAccessEndsOn: '2025-12-20' });
    expect(await codeOf(roster('old'))).toBe('INVALID_INPUT');
  });

  it('[R-ACC-031] a second identical commit changes nothing', async () => {
    await roster('t1');
    const again = await roster('t1');
    expect(again.value).toEqual({ added: 0, changed: 0, unchanged: 1 });
    expect(again.audit).toEqual([]);
  });
});

describe('roster commit and the term access end (3/3)', () => {
  it('[R-ACC-031] a roster that names a coordinator-added temporary worker makes the window a term window', async () => {
    await w.run((d) =>
      import('./access-temp').then((m) =>
        m.addTemporary(
          admin,
          UNIT,
          {
            email: 'new.worker@a.test',
            startsOn: '2026-01-05',
            endsOn: '2026-01-20',
            gradingMinutesPerWeek: 0,
            hrHireConfirmed: true,
          },
          termAt('2026-05-21'),
          d,
        ),
      ),
    );
    await roster('t1');
    expect((await memberOf('new.worker@a.test'))?.workerAccess).toMatchObject({
      kind: 'term',
      setBy: 'import',
      endsAt: '2026-05-22T07:00:00.000Z',
    });
  });
});

describe('setTermAccessEnd and applyTermEnd (1/3)', () => {
  it('[R-ACC-031] sets the end with an audit entry that records the old and new date', async () => {
    const out = await setEnd('2026-05-30');
    expect(out.value).toEqual({ termId: 't1', endsOn: '2026-05-30', before: '2026-05-21' });
    expect(out.audit[0]).toMatchObject({
      action: 'access.termEndSet',
      after: { endsOn: '2026-05-30' },
    });
  });

  it('[R-ACC-031] must cover the last event and be at most 60 days after the term ends', async () => {
    expect(await codeOf(setEnd('2026-05-13'))).toBe('INVALID_INPUT');
    expect(await codeOf(setEnd('2026-05-14'))).toBe('OK');
    expect(await codeOf(setEnd('2026-07-14'))).toBe('OK');
    expect(await codeOf(setEnd('2026-07-15'))).toBe('INVALID_INPUT');
    expect(await codeOf(setEnd('May 30'))).toBe('INVALID_INPUT');
  });

  it('[R-ACC-031] only the unit admin of the unit may set it', async () => {
    const other = { ...admin, units: { u2: ['unit_admin' as const] } };
    expect(
      await codeOf(
        w.run((d) =>
          setTermAccessEnd(other, UNIT, { termId: 't1', endsOn: '2026-05-30' }, limits, d),
        ),
      ),
    ).toBe('NOT_AUTHORIZED');
  });
});

describe('setTermAccessEnd and applyTermEnd (2/3)', () => {
  it("[R-ACC-031] a later end re-applies to the term's workers; a shorter end behaves like an early end", async () => {
    await roster('t1');
    const p = await w.store.findOne('orgs/orgA/people', 'emailLower', 'new.worker@a.test');
    await setEnd('2026-06-10');
    const longer = await w.run((d) => applyTermEnd(admin, UNIT, p?.id, 't1', d));
    expect(longer.value).toMatchObject({
      changed: true,
      releaseFrom: null,
      endsAt: '2026-06-11T07:00:00.000Z',
    });
    expect(longer.audit[0]).toMatchObject({ action: 'access.termEndApplied' });
    await setEnd('2026-05-20');
    const shorter = await w.run((d) => applyTermEnd(admin, UNIT, p?.id, 't1', d));
    expect(shorter.value).toMatchObject({
      changed: true,
      releaseFrom: '2026-05-21T07:00:00.000Z',
      noticeNow: false,
    });
    const same = await w.run((d) => applyTermEnd(admin, UNIT, p?.id, 't1', d));
    expect(same.value.changed).toBe(false);
  });

  it('[R-ACC-031] a worker on a later term keeps that later end when an earlier term is shortened', async () => {
    w.store.seed('orgs/orgA/units/u1/terms/spring', { workerAccessEndsOn: '2026-05-21' });
    await roster('t1');
    await roster('spring');
    const p = await w.store.findOne('orgs/orgA/people', 'emailLower', 'new.worker@a.test');
    await setEnd('2026-05-14');
    const out = await w.run((d) => applyTermEnd(admin, UNIT, p?.id, 't1', d));
    expect(out.value.changed).toBe(false);
  });
});

describe('setTermAccessEnd and applyTermEnd (3/3)', () => {
  it('[R-ACC-031] never touches a temporary worker or someone not on the term', async () => {
    const p = await w.store.findOne('orgs/orgA/people', 'emailLower', 'worker1@a.test');
    const out = await w.run((d) => applyTermEnd(admin, UNIT, p?.id, 't2', d));
    expect(out.value.changed).toBe(false);
    void OPEN_WINDOW;
  });
});
