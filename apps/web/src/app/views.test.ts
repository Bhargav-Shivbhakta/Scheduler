import { expect, it } from 'vitest';
import type { Session } from '../auth/session';
import { adminSessionFor } from '../api/mock/admin-seed';
import { areaOf, HOME, landing, mayUse, viewsOf } from './views';

const sessionOf = (role: string, kind = 'live'): Session => {
  const admin = adminSessionFor(role, kind);
  return {
    orgName: 'Example',
    themeId: 'default',
    timeZone: 'America/Los_Angeles',
    startedAt: 0,
    lastActiveAt: 0,
    inactivityMs: 1,
    maxMs: 1,
    ...(admin === undefined ? {} : { admin }),
  };
};

it('[R-UX-082] each kind of person gets exactly their own views', () => {
  expect(viewsOf(sessionOf('worker'))).toEqual(['worker']);
  expect(viewsOf(sessionOf('coordinator'))).toEqual(['coordinator']);
  expect(viewsOf(sessionOf('multi'))).toEqual(['worker', 'coordinator']);
  expect(viewsOf(sessionOf('orgadmin'))).toEqual(['org']);
  expect(viewsOf(sessionOf('owner', 'trial'))).toEqual(['owner']);
  expect(viewsOf(sessionOf('professor'))).toEqual(['worker']);
});

it('[R-UX-082] professors and ISAs may not use any admin view, and the owner has no coordinator view', () => {
  for (const role of ['worker', 'professor']) {
    for (const view of ['coordinator', 'org', 'owner'] as const)
      expect(mayUse(sessionOf(role), view)).toBe(false);
  }
  expect(mayUse(sessionOf('owner', 'trial'), 'coordinator')).toBe(false);
  expect(mayUse(sessionOf('owner', 'trial'), 'worker')).toBe(false);
  expect(mayUse(sessionOf('coordinator'), 'org')).toBe(false);
});

it('[R-UX-082] the address decides the view, and a person with no ISA role starts on their own home', () => {
  expect(areaOf('/admin/home')).toBe('coordinator');
  expect(areaOf('/admin')).toBe('coordinator');
  expect(areaOf('/org/units')).toBe('org');
  expect(areaOf('/owner/trial')).toBe('owner');
  expect(areaOf('/administrators')).toBe('worker');
  expect(areaOf('/exams')).toBe('worker');
  expect(landing(sessionOf('coordinator'), '/exams')).toBe(HOME.coordinator);
  expect(landing(sessionOf('orgadmin'), '/slots')).toBe('/org/units');
  expect(landing(sessionOf('owner', 'trial'), '/exams')).toBe('/owner/trial');
  expect(landing(sessionOf('multi'), '/exams')).toBeUndefined();
  expect(landing(sessionOf('worker'), '/exams')).toBeUndefined();
  expect(landing(sessionOf('coordinator'), '/admin/summary')).toBeUndefined();
});

it("[R-UX-082] a coordinator of two departments has both, and nobody else's", () => {
  const s = sessionOf('coordinator2');
  expect(s.admin?.units.map((u) => u.id)).toEqual(['u1', 'u2']);
  expect(sessionOf('coordinator').admin?.units.map((u) => u.id)).toEqual(['u1']);
});

it('[R-UX-082] the owner view exists only in a trial organization, and a records-only person reaches only their records', () => {
  const live = sessionOf('owner');
  const admin = { ...(live.admin as NonNullable<Session['admin']>), orgKind: 'live' as const };
  expect(viewsOf({ ...live, admin })).toEqual(['worker']);
  expect(viewsOf(sessionOf('owner', 'trial'))).toEqual(['owner']);
  const records = sessionOf('records');
  expect(records.admin).toMatchObject({ roles: [], units: [], recordsOnly: true });
  expect(landing(records, '/admin/home')).toBe('/records');
  expect(landing(records, '/exams')).toBe('/records');
  expect(landing(records, '/records')).toBeUndefined();
});
