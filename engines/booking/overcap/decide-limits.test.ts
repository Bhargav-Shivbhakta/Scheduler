import { expect, it } from 'vitest';
import type { Ctx } from '../../identity';
import { ctxOf, DAY, errorOf, iso, ledgerOf, NOW, trailDocs, UNIT_PATH } from '../testing.fakes';
import type { World } from '../testing.fakes';
import { decideOverCap } from './decide';
import { ADMIN, APPROVE, ask, bookingDoc, DECLINE, doc, overWorld } from './testing.fakes';

const decide = (w: World, path: string, d: unknown = APPROVE, version = 1, ctx = ADMIN) =>
  decideOverCap(ctx, path, d, version, w.runtime);
const types = (w: World) => trailDocs(w.store).events.map((e) => e['type']);
const actions = (w: World) => trailDocs(w.store).audit.map((a) => a['action']);

// what the coordinator may do
it('[R-HRS-056] a cut that has grown since the worker agreed needs their confirmation first; the request stays open', async () => {
  const w = overWorld();
  const r = await ask(w); // confirmed a maximum of 1110
  w.store.seed(ledgerOf('w1'), {
    allocatedByUnit: { u1: 1150 },
    workMinutes: 30,
    entries: [{ slotPath: 'orgs/o1/units/u1/events/e9/slots/s1', unitId: 'u1', minutes: 30 }],
    version: 1,
  });
  expect((await errorOf(decide(w, r.requestPath))).code).toBe('NEEDS_WORKER_RECONFIRM');
  expect(doc(w, r.requestPath)).toMatchObject({ state: 'pending', version: 1 });
  expect(types(w)).toContain('overcap.reconfirmNeeded');
  expect(w.store.at(ledgerOf('w1'))).toMatchObject({ workMinutes: 30, version: 1 });
});

it('[R-HRS-050] when this unit’s grading cannot cover the cut it answers with the neutral words and stays open', async () => {
  const w = overWorld();
  const r = await ask(w);
  w.store.seedMember('orgs/o1/units/u2/memberships/w1', {
    roles: ['worker'],
    workerAccess: {
      startsAt: '2020-01-01T00:00:00.000Z',
      endsAt: '2099-01-01T00:00:00.000Z',
      kind: 'term',
      termIds: [],
      setBy: 'import',
      noticeSentFor: null,
    },
    active: true,
    defaultGradingMinutesPerWeek: 1150,
  });
  w.store.seed(ledgerOf('w1'), {
    allocatedByUnit: { u1: 20, u2: 1150 },
    workMinutes: 0,
    entries: [],
    version: 1,
  });
  const e = await errorOf(decide(w, r.requestPath));
  expect(e).toMatchObject({
    code: 'ALLOCATION_TOO_LOW',
    details: { limitMinutes: 1200, expiresAt: iso(NOW + DAY) },
  });
  expect(e.message).toBe(
    "This request can't be approved in this department. Lowering this department's grading hours for the week is not enough to keep the total within {limit} hours, and approvals across departments aren't available yet. You can decline it. Otherwise it expires on {date, time}.",
  );
  expect(e.message).not.toMatch(/u2|1150/);
  expect(doc(w, r.requestPath)).toMatchObject({ state: 'pending' });
  expect(types(w)).toContain('overcap.notApprovable');
  expect((await decide(w, r.requestPath, DECLINE)).state).toBe('declined');
});

it('[R-HRS-053] a coordinator can never decide their own request, and the refusal is audited', async () => {
  const w = overWorld({ workers: ['a1'] });
  const self: Ctx = {
    orgId: 'o1',
    pid: 'a1',
    oa: false,
    units: { u1: ['worker', 'unit_admin'] },
  };
  const { details } = await (async () => {
    const { numbersOf } = await import('./testing.fakes');
    return numbersOf(w, 'a1');
  })();
  expect(details['maxGradingMinutes']).toBe(1110);
  const { requestOverCap } = await import('./create');
  const { EVENT_PATH } = await import('../testing.fakes');
  const r = await requestOverCap(
    self,
    EVENT_PATH,
    {
      reasonCode: 'other',
      otherCampusJob: 'no',
      textVersion: 'worker-v2',
      maxGradingMinutes: 1110,
    },
    w.runtime,
  );
  expect((await errorOf(decide(w, r.requestPath, APPROVE, 1, self))).code).toBe('SELF_DECISION');
  expect((await errorOf(decide(w, r.requestPath, DECLINE, 1, self))).code).toBe('SELF_DECISION');
  expect(doc(w, r.requestPath)).toMatchObject({ state: 'pending', version: 1 });
  const refused = trailDocs(w.store).audit.filter((a) => a['action'] === 'overcap.refused');
  expect(refused).toHaveLength(2);
  expect(refused[0]).toMatchObject({
    actorId: 'a1',
    reason: 'SELF_DECISION',
    target: r.requestPath,
  });
  const other = { ...ADMIN, pid: 'a2' };
  w.store.seedMember(`${UNIT_PATH}/memberships/a2`, { roles: ['unit_admin'], active: true });
  expect((await decide(w, r.requestPath, APPROVE, 1, other)).state).toBe('approved');
});

it('[R-HRS-059] only a unit admin of the slot’s unit may decide: hosts, workers, other units and other orgs are refused and audited', async () => {
  const w = overWorld();
  const r = await ask(w);
  const callers: Ctx[] = [
    ctxOf('h1', 'host'),
    ctxOf('w2'),
    { orgId: 'o1', pid: 'a9', oa: true, units: {} },
    { orgId: 'o1', pid: 'a9', oa: false, units: { u2: ['unit_admin'] } },
    { orgId: 'o2', pid: 'a9', oa: false, units: { u1: ['unit_admin'] } },
  ];
  for (const c of callers) {
    expect((await errorOf(decide(w, r.requestPath, APPROVE, 1, c))).code).toBe('NOT_AUTHORIZED');
  }
  expect(doc(w, r.requestPath)).toMatchObject({ state: 'pending', version: 1 });
  expect(actions(w).filter((a) => a === 'overcap.refused')).toHaveLength(4);
  expect(w.store.at(r.slotPath)).toMatchObject({ state: 'open' });
});

it('declining reopens the slot with a fixed code and tells Notifications; it is not a drop', async () => {
  const w = overWorld();
  const r = await ask(w);
  const done = await decide(w, r.requestPath, DECLINE);
  expect(done).toMatchObject({ state: 'declined', allocatedMinutes: null, version: 2 });
  expect(doc(w, r.requestPath)).toMatchObject({
    state: 'declined',
    endReason: 'staffing',
    decidedBy: 'a1',
  });
  const slot = w.store.at(r.slotPath);
  expect(slot).toMatchObject({ state: 'open', held: false, version: 3, updatedBy: 'system' });
  expect(w.store.at(`${r.slotPath}/private/hold`)).toBeUndefined();
  expect(bookingDoc(w, 'w1')).toMatchObject({ pending: [], assignments: [] });
  expect(w.store.paths(`${UNIT_PATH}/drops/`)).toEqual([]);
  expect(w.store.at(ledgerOf('w1'))).toBeUndefined();
  expect(types(w)).toEqual(expect.arrayContaining(['overcap.declined', 'slot.holdEnded']));
});

it('refuses a stale version, a closed request and a missing one, and writes nothing', async () => {
  const w = overWorld();
  const r = await ask(w);
  expect((await errorOf(decide(w, r.requestPath, APPROVE, 7))).code).toBe('STALE_VERSION');
  await decide(w, r.requestPath);
  expect((await errorOf(decide(w, r.requestPath, APPROVE, 2))).code).toBe('REQUEST_NOT_PENDING');
  const missing = `${UNIT_PATH}/overcapRequests/nope`;
  expect((await errorOf(decide(w, missing))).code).toBe('REQUEST_NOT_FOUND');
});

it('refuses an approval without the ticked confirmation, with an old text, or a bad decision', async () => {
  const w = overWorld();
  const r = await ask(w);
  const bad = [
    { kind: 'approve', coordinatorConfirmed: false, textVersion: 'coordinator-v1' },
    { kind: 'approve', coordinatorConfirmed: true },
    { kind: 'decline', reason: 'they are slow' },
    { kind: 'decline', reason: 'performance' },
    { kind: 'maybe' },
    null,
  ];
  for (const d of bad)
    expect((await errorOf(decide(w, r.requestPath, d))).code).toBe('INVALID_INPUT');
  const old = { ...APPROVE, textVersion: 'coordinator-v0' };
  expect((await errorOf(decide(w, r.requestPath, old))).code).toBe('INVALID_INPUT');
  expect((await errorOf(decide(w, r.requestPath, APPROVE, 0))).code).toBe('INVALID_INPUT');
  expect((await errorOf(decide(w, 'orgs/o1/units/u1', APPROVE))).code).toBe('INVALID_INPUT');
  expect(doc(w, r.requestPath)).toMatchObject({ state: 'pending', version: 1 });
});
