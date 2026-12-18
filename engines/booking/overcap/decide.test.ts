import { expect, it } from 'vitest';
import {
  bookingOf,
  DAY,
  errorOf,
  iso,
  ledgerOf,
  NOW,
  trailDocs,
  UNIT_PATH,
} from '../testing.fakes';
import type { World } from '../testing.fakes';
import { decideOverCap } from './decide';
import { ADMIN, APPROVE, ask, bookingDoc, doc, overWorld } from './testing.fakes';

const decide = (w: World, path: string, d: unknown = APPROVE, version = 1, ctx = ADMIN) =>
  decideOverCap(ctx, path, d, version, w.runtime);
const types = (w: World) => trailDocs(w.store).events.map((e) => e['type']);

// approving a request (flow 10)
it('[R-HRS-027] assigns the slot, lowers this unit’s allocation, adds the work and records the decision in one go', async () => {
  const w = overWorld();
  const r = await ask(w);
  const commits = w.store.commits.length;
  const done = await decide(w, r.requestPath);
  expect(done).toMatchObject({ state: 'approved', version: 2, allocatedMinutes: 1110 });
  expect(w.store.commits.length).toBe(commits + 1);
  const slot = w.store.at(r.slotPath);
  expect(slot).toMatchObject({ state: 'assigned', held: false, updatedBy: 'system' });
  expect(w.store.at(`${r.slotPath}/private/hold`)).toBeUndefined();
  expect(w.store.at(`${r.slotPath}/private/assignment`)).toMatchObject({
    assigneeId: 'w1',
  });
  expect(w.store.at(ledgerOf('w1'))).toMatchObject({
    allocatedByUnit: { u1: 1110 },
    workMinutes: 90,
  });
  expect(bookingDoc(w, 'w1')).toMatchObject({ pending: [] });
  expect((bookingDoc(w, 'w1')?.['assignments'] as unknown[])[0]).toMatchObject({
    slotPath: r.slotPath,
    minutes: 90,
  });
  expect(doc(w, r.requestPath)).toMatchObject({
    state: 'approved',
    coordinatorConfirmed: true,
    coordinatorTextVersion: 'coordinator-v1',
    decidedBy: 'a1',
    approvedAt: iso(NOW),
    weekKey: '2027-W10',
  });
  expect(types(w)).toEqual(expect.arrayContaining(['overcap.approved', 'slot.claimed']));
});

it('[R-HRS-031] every step is saved with its time and an audit entry in the hours category, with codes only', async () => {
  const w = overWorld();
  const r = await ask(w);
  await decide(w, r.requestPath);
  const entries = trailDocs(w.store).audit.filter((a) =>
    String(a['action']).startsWith('overcap.'),
  );
  expect(entries.map((e) => e['action'])).toEqual(['overcap.requested', 'overcap.approved']);
  for (const e of entries) {
    expect(e['categories']).toEqual(['hours']);
    expect(e['subjectIds']).toEqual(['w1']);
    expect(e['target']).toBe(r.requestPath);
  }
  expect(JSON.stringify(entries)).not.toMatch(/note|text/i);
});

it('[R-HRS-040] at the expiry instant it is refused and ends as expired; one millisecond earlier it is approved', async () => {
  const early = overWorld();
  const r1 = await ask(early);
  early.clock = NOW + DAY - 1;
  expect((await decide(early, r1.requestPath)).state).toBe('approved');
  const late = overWorld();
  const r2 = await ask(late);
  late.clock = NOW + DAY;
  expect((await errorOf(decide(late, r2.requestPath))).code).toBe('REQUEST_EXPIRED');
  expect(doc(late, r2.requestPath)).toMatchObject({ state: 'expired' });
  expect(late.store.at(r2.slotPath)).toMatchObject({ state: 'open', held: false });
  expect(late.store.at(`${r2.slotPath}/private/assignment`)).toMatchObject({ assigneeId: null });
  expect(types(late)).toEqual(expect.arrayContaining(['overcap.expired', 'slot.holdEnded']));
});

it('[R-HRS-027] runs the claim checks again: a worker who has since left the unit, or who now clashes, is refused', async () => {
  const left = overWorld();
  const r = await ask(left);
  left.store.seedMember(`${UNIT_PATH}/memberships/w1`, {
    roles: ['worker'],
    workerAccess: {
      startsAt: '2020-01-01T00:00:00.000Z',
      endsAt: '2099-01-01T00:00:00.000Z',
      kind: 'term',
      termIds: [],
      setBy: 'import',
      noticeSentFor: null,
    },
    active: false,
    defaultGradingMinutesPerWeek: 1150,
  });
  expect(await errorOf(decide(left, r.requestPath))).toMatchObject({
    code: 'NOT_ELIGIBLE',
    reason: 'NOT_MEMBER',
  });
  const clash = overWorld();
  const r2 = await ask(clash);
  const b = bookingDoc(clash, 'w1') as { assignments: unknown[] };
  const other = { slotPath: 'orgs/o1/units/u1/events/e7/slots/s1', unitId: 'u1', eventId: 'e7' };
  const times = {
    startsAt: NOW + DAY * 2,
    endsAt: NOW + DAY * 3,
    minutes: 60,
    bufferMinutes: 15,
  };
  clash.store.seed(bookingOf('w1'), {
    ...b,
    assignments: [{ ...other, ...times, eventVersion: 1 }],
  });
  expect(clash.store.at(`${r2.slotPath}/private/hold`)).toBeDefined();
  expect(await errorOf(decide(clash, r2.requestPath))).toMatchObject({ code: 'NOT_ELIGIBLE' });
});

it('[R-HRS-027] the hard limit still applies at approval: work that has grown past it is HOUR_CAP_HARD', async () => {
  const w = overWorld();
  const r = await ask(w);
  w.store.seed(ledgerOf('w1'), {
    allocatedByUnit: { u1: 0 },
    workMinutes: 1150,
    entries: [{ slotPath: 'orgs/o1/units/u1/events/e9/slots/s1', unitId: 'u1', minutes: 1150 }],
    version: 1,
  });
  expect((await errorOf(decide(w, r.requestPath))).code).toBe('HOUR_CAP_HARD');
  expect(doc(w, r.requestPath)).toMatchObject({ state: 'pending' });
});

it('[R-HRS-027] the survey gate is checked again for a claim request', async () => {
  const w = overWorld();
  const r = await ask(w);
  w.store.seed('orgs/o1/flags/current', { overCapRequestsEnabled: true, surveysEnabled: true });
  const b = bookingDoc(w, 'w1') as Record<string, unknown>;
  w.store.seed(bookingOf('w1'), { ...b, pendingSurveyCount: 1 });
  expect(await errorOf(decide(w, r.requestPath))).toMatchObject({
    code: 'NOT_ELIGIBLE',
    reason: 'SURVEY_PENDING',
  });
});
