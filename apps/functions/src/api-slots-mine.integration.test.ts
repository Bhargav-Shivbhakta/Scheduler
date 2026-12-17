import { expect, it } from 'vitest';
import { slotsClaim } from './api-claim';
import { slotsListMine } from './api-slots-mine';
import { DAY, EVENT_PATH, NOW, START, iso, makeApi, slotPath } from './api-world.fakes';
import type { ApiWorld } from './api-world.fakes';

const mine = (w: ApiWorld, data: unknown = {}) => slotsListMine('tok', data, w.rt);
const claim = (w: ApiWorld) => slotsClaim('tok', { eventPath: EVENT_PATH }, w.rt);

it('[R-API-013] slots.listMine: is empty for a new worker', async () => {
  const w = makeApi();
  expect(await mine(w)).toEqual({ slots: [], outcomes: [] });
});

it('[R-API-013] slots.listMine: shows a claimed shift as assigned with the late-drop time', async () => {
  const w = makeApi();
  await claim(w);
  const out = await mine(w);
  expect(out.slots).toHaveLength(1);
  expect(out.slots[0]).toMatchObject({
    state: 'assigned',
    title: 'midterm',
    courseCode: 'CS 101',
    lateFrom: iso(START - 24 * 3_600_000),
  });
  expect(out.slots[0]).not.toHaveProperty('change');
});

it('[R-API-013] slots.listMine: shows what changed after the claim, and nothing before it', async () => {
  const w = makeApi();
  await claim(w);
  const before = { startsAt: iso(START), endsAt: iso(START + 3_600_000), locationIds: ['r1'] };
  const after = { ...before, locationIds: ['r2'] };
  w.store.seed(`${EVENT_PATH}/private/lastChange`, {
    version: 4,
    changedAt: iso(NOW - DAY),
    before,
    after,
  });
  expect((await mine(w)).slots[0]).not.toHaveProperty('change');
  w.store.seed(`${EVENT_PATH}/private/lastChange`, {
    version: 4,
    changedAt: iso(NOW + 1000),
    before,
    after,
  });
  expect((await mine(w)).slots[0]).toMatchObject({
    change: { what: 'room', noticeUrl: '#/notices/u1/e1' },
  });
  w.store.seed(`${EVENT_PATH}/private/lastChange`, {
    version: 5,
    changedAt: iso(NOW + 1000),
    before,
    after: { ...after, startsAt: iso(START + 3_600_000), endsAt: iso(START + 7_200_000) },
  });
  expect((await mine(w)).slots[0]).toMatchObject({ change: { what: 'both' } });
});

it('[R-API-013] slots.listMine: shows another worker nothing of this shift', async () => {
  const w = makeApi();
  await claim(w);
  w.as('w2');
  expect((await mine(w)).slots).toEqual([]);
});

it('[R-API-013] slots.listMine: lists an open over-20 request as requested, and an ended one as an outcome', async () => {
  const w = makeApi();
  const base = { personId: 'w1', slotPath: slotPath(1), eventId: 'e1', weekKey: '2027-W10' };
  w.store.seed('orgs/o1/units/u1/overcapRequests/q1', {
    ...base,
    state: 'pending',
    expiresAt: iso(NOW + DAY),
  });
  w.store.seed('orgs/o1/units/u1/overcapRequests/q2', {
    ...base,
    state: 'approved',
    expiresAt: iso(NOW + DAY),
    decidedAt: iso(NOW - DAY),
  });
  w.store.seed('orgs/o1/units/u1/overcapRequests/q3', {
    ...base,
    state: 'declined',
    expiresAt: iso(NOW - 30 * DAY),
    decidedAt: iso(NOW - 30 * DAY),
  });
  w.store.seed('orgs/o1/units/u1/overcapRequests/q4', {
    ...base,
    personId: 'w2',
    state: 'pending',
    expiresAt: iso(NOW + DAY),
  });
  const out = await mine(w);
  expect(out.slots).toHaveLength(1);
  expect(out.slots[0]).toMatchObject({ state: 'requested', request: { approvable: true } });
  expect(out.outcomes).toEqual([{ id: 'q2', kind: 'approved', title: 'midterm, CS 101' }]);
});

it('[R-API-013] slots.listMine: shows a moved request with the numbers for the choice', async () => {
  const w = makeApi();
  w.store.seed('orgs/o1/units/u1/overcapRequests/q1', {
    personId: 'w1',
    slotPath: slotPath(1),
    eventId: 'e1',
    weekKey: '2027-W10',
    state: 'awaiting_worker',
    requestedMinutes: 90,
    expiresAt: iso(NOW + DAY),
  });
  const slot = (await mine(w)).slots[0];
  expect(slot).toMatchObject({ state: 'moved', move: { decideBy: iso(NOW + DAY) } });
  expect(slot).toHaveProperty('move.numbers.thisShiftMinutes', 90);
});

it('[R-API-013] slots.listMine: a moved request whose week is not in the four-week window is a broken record, not week two', async () => {
  const w = makeApi();
  w.store.seed('orgs/o1/units/u1/overcapRequests/q1', {
    personId: 'w1',
    slotPath: slotPath(1),
    eventId: 'e1',
    weekKey: '1999-W01',
    state: 'awaiting_worker',
    requestedMinutes: 90,
    expiresAt: iso(NOW + DAY),
  });
  await expect(mine(w)).rejects.toMatchObject({ code: 'RECORD_INVALID' });
});

it('[R-API-013] slots.listMine: a moved request without its minutes is a broken record, not zero', async () => {
  const w = makeApi();
  w.store.seed('orgs/o1/units/u1/overcapRequests/q1', {
    personId: 'w1',
    slotPath: slotPath(1),
    eventId: 'e1',
    weekKey: '2027-W10',
    state: 'awaiting_worker',
    expiresAt: iso(NOW + DAY),
  });
  await expect(mine(w)).rejects.toMatchObject({ code: 'RECORD_INVALID' });
});
