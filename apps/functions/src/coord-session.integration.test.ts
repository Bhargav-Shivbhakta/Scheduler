import { expect, it } from 'vitest';
import { sessionMe } from './coord-session';
import { NOW, ORG, asTrial, auditOf, coordWorld, failure } from './coord-world.fakes';
import type { ApiWorld } from './api-world.fakes';

const me = (w: ApiWorld, data: unknown = {}) => sessionMe('tok', data, w.rt);

it('[R-API-030] session.me: answers from the verified session alone: org, roles, administered units, term', async () => {
  const w = coordWorld();
  const out = await me(w);
  expect(out).toMatchObject({
    orgId: ORG,
    orgKind: 'live',
    recordsOnly: false,
    roles: ['unit_admin'],
    units: [{ id: 'u1', name: 'Computer Science' }],
    termId: 't1',
    termEndsOn: '2027-05-14',
  });
  expect(Object.keys(out)).not.toContain('trialEndsOn');
  expect(Object.keys(out)).not.toContain('needsSecondFactor');
  expect((await failure(me(w, { orgId: 'o2' }))).message).toBe('The request is not valid.');
});

it('[R-API-030] session.me: a host or worker lists no units, an org admin has the org_admin role', async () => {
  const w = coordWorld();
  w.ctx = { orgId: ORG, pid: 'h1', oa: true, units: { u1: ['host', 'worker'] } };
  const out = await me(w);
  expect(out.roles).toEqual(['worker', 'host', 'org_admin']);
  expect(out.units).toEqual([]);
});

it('[R-API-030] session.me: with admin roles withheld for a missing second factor, no unit_admin and needsSecondFactor', async () => {
  const w = coordWorld();
  w.ctx = { orgId: ORG, pid: 'a1', oa: false, units: {}, withheldRoles: ['unit_admin', 'host'] };
  const out = await me(w);
  // The same flag and list as prefs.get (api-prefs secondFactor).
  expect(out).toMatchObject({
    roles: [],
    units: [],
    needsSecondFactor: true,
    unlocks: ['unit_admin', 'host'],
  });
});

it('[R-API-039] session.me: a records-only session is answered with recordsOnly and nothing else about the org', async () => {
  const w = coordWorld();
  w.ctx = { orgId: ORG, pid: 'w1', oa: false, units: {}, recordsOnly: true };
  expect(await me(w)).toEqual({
    orgId: ORG,
    orgKind: 'live',
    recordsOnly: true,
    roles: [],
    units: [],
  });
});

it('[R-API-030] session.me: a trial org says trial and the trial end date in the org zone', async () => {
  const w = coordWorld();
  asTrial(w);
  const out = await me(w);
  // 2027-04-01T06:59Z is still 31 March in Los Angeles (PDT).
  expect(out).toMatchObject({ orgKind: 'trial', trialEndsOn: '2027-03-31' });
});

it('[R-API-030] session.me: no current term gives termId null and termEndsOn null', async () => {
  const w = coordWorld();
  w.store.docs.delete(`orgs/${ORG}/terms/t1`);
  expect(await me(w)).toMatchObject({ termId: null, termEndsOn: null });
  w.store.seed(`orgs/${ORG}/terms/t0`, { startsOn: '2026-08-20', endsOn: '2026-12-18' });
  expect(await me(w)).toMatchObject({ termId: null, termEndsOn: null });
});

it('[R-API-030] session.me: a term ending the day after DST starts: termEndsOn is the stored org-zone date and "today" follows the zone', async () => {
  const w = coordWorld();
  // DST starts Sun 2027-03-14. At 2027-03-14 08:30 UTC it is still 00:30 PST on the 14th in Los Angeles.
  w.store.seed(`orgs/${ORG}/terms/t1`, { startsOn: '2027-03-01', endsOn: '2027-03-14' });
  w.clock = Date.UTC(2027, 2, 14, 8, 30);
  expect(await me(w)).toMatchObject({ termId: 't1', termEndsOn: '2027-03-14' });
  // 2027-03-15 06:59 UTC is 23:59 PDT on the 14th: still the last day; one minute later it is over.
  w.clock = Date.UTC(2027, 2, 15, 6, 59);
  expect(await me(w)).toMatchObject({ termId: 't1' });
  w.clock = Date.UTC(2027, 2, 15, 7, 0);
  expect(await me(w)).toMatchObject({ termId: null });
});

it('[R-API-035] session.me: writes an ordinary audit read entry for the caller with no values', async () => {
  const w = coordWorld();
  w.clock = NOW;
  await me(w);
  const entry = auditOf(w).find((a) => a['action'] === 'session.read');
  expect(entry).toMatchObject({ actorId: 'a1', categories: ['identity'] });
  expect(JSON.stringify(entry)).not.toContain('Computer Science');
});

it('[R-API-046] session.me: counts as a read under the 60 a minute limit', async () => {
  const w = coordWorld();
  for (let i = 0; i < 60; i += 1) await me(w);
  expect((await failure(me(w))).code).toBe('RATE_LIMITED');
});

it('[R-API-030] session.me: a term ending the day after DST ends keeps its last day to 23:59 local, then ends', async () => {
  const w = coordWorld();
  // DST ends Sun 2027-11-07 in Los Angeles; the term's last day is Mon 2027-11-08 (PST, UTC-8).
  w.store.seed(`orgs/${ORG}/terms/t1`, { startsOn: '2027-08-23', endsOn: '2027-11-08' });
  w.clock = Date.UTC(2027, 10, 9, 7, 59);
  expect(await me(w)).toMatchObject({ termId: 't1', termEndsOn: '2027-11-08' });
  w.clock = Date.UTC(2027, 10, 9, 8, 0);
  expect(await me(w)).toMatchObject({ termId: null, termEndsOn: null });
});
