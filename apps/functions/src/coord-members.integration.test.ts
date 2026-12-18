import type { Ctx } from '@scheduler/engine-identity';
import { expect, it } from 'vitest';
import { MEMBERS_PAGE, membersList } from './coord-members';
import {
  ADMIN,
  NOW,
  ORG,
  UNIT_PATH,
  asTrial,
  auditOf,
  coordWorld,
  failure,
} from './coord-world.fakes';
import { bookingOf, emptyBooking } from './api-world.fakes';
import type { ApiWorld } from './api-world.fakes';

const list = (w: ApiWorld, extra: Record<string, unknown> = {}) =>
  membersList('tok', { unitPath: UNIT_PATH, ...extra }, w.rt);
const WINDOW = {
  startsAt: '2020-01-01T00:00:00.000Z',
  endsAt: '2099-01-01T00:00:00.000Z',
  kind: 'term',
  termIds: [],
  setBy: 'import',
  noticeSentFor: null,
};

it('[R-API-031] members.list: the unit’s workers with name, role, access window, state and future shifts only', async () => {
  const w = coordWorld();
  w.store.seed(
    bookingOf('w1'),
    emptyBooking({
      assignments: [
        { unitId: 'u1', startsAt: new Date(NOW + 86_400_000).toISOString() },
        { unitId: 'u1', startsAt: new Date(NOW - 86_400_000).toISOString() },
        { unitId: 'u2', startsAt: new Date(NOW + 86_400_000).toISOString() },
      ],
    }),
  );
  const out = await list(w);
  expect(out.nextCursor).toBeNull();
  expect(out.members.map((m) => m.personId)).toEqual(['w1', 'w2']);
  expect(out.members[0]).toMatchObject({
    displayName: 'Name w1',
    role: 'worker',
    kind: 'term',
    startsAt: WINDOW.startsAt,
    endsAt: WINDOW.endsAt,
    setBy: { role: 'import', displayName: null },
    active: true,
    recordsOnly: false,
    futureShifts: 1,
  });
  const text = JSON.stringify(out);
  for (const secret of [
    '@x.test',
    'emailLower',
    'allocat',
    'defaultGrading',
    'late',
    'busy',
    'claim',
  ])
    expect(text).not.toContain(secret);
});

it('[R-API-031] members.list: setBy is the role and display name of whoever set it, never an email or ID', async () => {
  const w = coordWorld();
  w.store.seedMember(`${UNIT_PATH}/memberships/w1`, {
    roles: ['worker'],
    active: true,
    workerAccess: { ...WINDOW, kind: 'temporary', setBy: 'coordinator' },
    updatedBy: 'a1',
  });
  const out = await list(w);
  expect(out.members[0]?.setBy).toEqual({ role: 'coordinator', displayName: 'Name a1' });
});

it('[R-API-031] members.list: an ended window is records-only, not active, with no future shifts', async () => {
  const w = coordWorld();
  w.store.seedMember(`${UNIT_PATH}/memberships/w1`, {
    roles: [],
    active: false,
    workerAccess: { ...WINDOW, endsAt: '2027-03-01T08:00:00.000Z' },
  });
  const m = (await list(w)).members.find((x) => x.personId === 'w1');
  expect(m).toMatchObject({ active: false, recordsOnly: true, futureShifts: 0 });
});

it('[R-API-042] members.list: an empty unit gives an empty page and a null cursor', async () => {
  const w = coordWorld([]);
  expect(await list(w)).toEqual({ members: [], nextCursor: null });
});

it('[R-API-042] members.list: pages of 50 continue with no duplicates and end with a null cursor', async () => {
  const pids = Array.from({ length: 120 }, (_, i) => `p${String(i).padStart(3, '0')}`);
  const w = coordWorld(pids);
  const seen: string[] = [];
  let cursor: string | null = null;
  let pages = 0;
  do {
    const out = await list(w, cursor === null ? {} : { cursor });
    expect(out.members.length).toBeLessThanOrEqual(MEMBERS_PAGE);
    seen.push(...out.members.map((m) => m.personId));
    cursor = out.nextCursor;
    pages += 1;
  } while (cursor !== null);
  expect(pages).toBe(3);
  expect(seen).toHaveLength(120);
  expect(new Set(seen).size).toBe(seen.length);
});

it('[R-API-042] members.list: a cursor made for another unit or garbage is INVALID_INPUT and audited as refused', async () => {
  const w = coordWorld(Array.from({ length: 60 }, (_, i) => `p${String(i).padStart(3, '0')}`));
  const first = await list(w);
  w.ctx = { ...ADMIN, units: { u1: ['unit_admin'], u2: ['unit_admin'] } };
  const other = `orgs/${ORG}/units/u2`;
  const e = await failure(membersList('tok', { unitPath: other, cursor: first.nextCursor }, w.rt));
  expect(e.message).toBe('The request is not valid.');
  expect((await failure(list(w, { cursor: 'zzz' }))).message).toBe('The request is not valid.');
  const refused = auditOf(w).filter(
    (a) => a['action'] === 'read.denied' && a['reason'] === 'INVALID_INPUT',
  );
  expect(refused).toHaveLength(2);
});

it('[R-API-035] members.list: each page writes one disclosure naming the people, with no minutes and no names', async () => {
  const w = coordWorld();
  await list(w);
  const reads = auditOf(w).filter((a) => a['action'] === 'read');
  expect(reads).toHaveLength(1);
  expect(reads[0]).toMatchObject({
    actorId: 'a1',
    subjectIds: ['w1', 'w2'],
    recipient: 'a1',
    recipientKind: 'school_official',
    basis: 'legitimate_educational_interest',
    purpose: 'staff_management',
  });
  expect(JSON.stringify(reads[0])).not.toContain('Name w1');
});

it('[R-API-035] [R-API-037] members.list: in a trial org it works and is logged with the trial labels', async () => {
  const w = coordWorld();
  asTrial(w);
  expect((await list(w)).members).toHaveLength(2);
  expect(auditOf(w).find((a) => a['action'] === 'read')).toMatchObject({
    recipientKind: 'trial_participant',
    basis: 'trial_consent',
    purpose: 'staff_management',
  });
});

it('[R-API-038] members.list: org admin, host and another unit’s admin get NOT_AUTHORIZED, each audited', async () => {
  const w = coordWorld();
  const callers: Ctx[] = [
    { orgId: ORG, pid: 'o9', oa: true, units: {} },
    { orgId: ORG, pid: 'h1', oa: false, units: { u1: ['host' as const] } },
    { orgId: ORG, pid: 'a2', oa: false, units: { u2: ['unit_admin' as const] } },
  ];
  for (const c of callers) {
    w.ctx = c;
    expect((await failure(list(w))).code).toBe('NOT_AUTHORIZED');
  }
  expect(auditOf(w).filter((a) => a['action'] === 'read.denied')).toHaveLength(3);
  expect(auditOf(w).filter((a) => a['action'] === 'read')).toHaveLength(0);
});

it('[R-API-038] members.list: another unit, another org and an unknown unit all answer the same', async () => {
  const w = coordWorld();
  const ask = (unitPath: string) => failure(membersList('tok', { unitPath }, w.rt));
  const known = await ask(`orgs/${ORG}/units/u2`);
  expect(await ask(`orgs/${ORG}/units/nope`)).toEqual(known);
  expect(await ask('orgs/o2/units/u1')).toEqual(known);
  expect(known.code).toBe('NOT_AUTHORIZED');
  expect(JSON.stringify(auditOf(w))).not.toContain('o2/units');
});

it('[R-API-039] members.list: a records-only session is refused', async () => {
  const w = coordWorld();
  w.ctx = { orgId: ORG, pid: 'w1', oa: false, units: {}, recordsOnly: true };
  expect((await failure(list(w))).code).toBe('NOT_AUTHORIZED');
});

it('[R-API-037] members.list: a trial session without its phone factor has no unit_admin and is refused', async () => {
  const w = coordWorld();
  asTrial(w);
  w.ctx = { orgId: ORG, pid: 'a1', oa: false, units: {}, mfaRequired: true };
  expect((await failure(list(w))).code).toBe('NOT_AUTHORIZED');
});
