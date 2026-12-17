import { expect, it } from 'vitest';
import { releaseSlot } from '../release';
import {
  assignmentOf,
  ctxOf,
  DAY,
  errorOf,
  EVENT_PATH,
  iso,
  ledgerOf,
  NOW,
  slotPath,
  trailDocs,
  UNIT_PATH,
} from '../testing.fakes';
import { confirmOverCap } from './confirm';
import { decideOverCap } from './decide';
import { sweepOverCapRequests } from './sweep';
import { withdrawOverCap } from './withdraw';
import {
  ADMIN,
  APPROVE,
  bookingDoc,
  doc,
  movedOver,
  requestIn,
  reasonInput,
} from './testing.fakes';

const w1 = ctxOf('w1');
const keep = { ...reasonInput, textVersion: 'worker-v2', maxGradingMinutes: 1080 };
const types = (w: Parameters<typeof requestIn>[0]) =>
  trailDocs(w.store).events.map((e) => e['type']);

// an admin move that puts a kept worker over the limit
it('[R-HRS-052] creates a request that waits for the worker: not confirmed, not decidable, slot kept', async () => {
  const { w, outcome } = await movedOver();
  expect(outcome).toMatchObject({ outcome: 'completed', requested: 1, released: 0, moved: 0 });
  const path = requestIn(w);
  expect(doc(w, path)).toMatchObject({
    state: 'awaiting_worker',
    workerConfirmed: false,
    origin: 'event_moved',
    reasonCode: 'event_moved',
    confirmedMaxGradingMinutes: null,
    otherCampusJob: null,
    expiresAt: iso(NOW + DAY),
  });
  expect(w.store.at(slotPath(1))).toMatchObject({ state: 'assigned' });
  expect(w.store.at(assignmentOf(1))).toMatchObject({ assigneeId: 'w1' });
  expect(w.store.at(ledgerOf('w1'))).toMatchObject({ workMinutes: 0, entries: [] });
  expect(bookingDoc(w, 'w1')).toMatchObject({ assignments: [] });
  expect((bookingDoc(w, 'w1')?.['pending'] as unknown[])[0]).toMatchObject({
    requestPath: path,
    origin: 'event_moved',
    minutes: 120,
  });
  expect(types(w)).toContain('overcap.awaitingWorker');
  expect(w.store.at(EVENT_PATH)).toMatchObject({ status: 'locked' });
  expect(await errorOf(decideOverCap(ADMIN, path, APPROVE, 1, w.runtime))).toMatchObject({
    code: 'REQUEST_NOT_PENDING',
  });
});

it('[R-HRS-052] only the worker’s own call can confirm it; anyone else is NOT_AUTHORIZED and nothing changes', async () => {
  const { w } = await movedOver();
  const path = requestIn(w);
  for (const c of [ctxOf('w2'), ADMIN, ctxOf('h1', 'host')]) {
    expect((await errorOf(confirmOverCap(c, path, keep, w.runtime))).code).toBe('NOT_AUTHORIZED');
  }
  expect(doc(w, path)).toMatchObject({ state: 'awaiting_worker', workerConfirmed: false });
});

it('[R-HRS-052] Keep: the worker sees their numbers, confirms the same text, and then the coordinator can approve', async () => {
  const { w } = await movedOver();
  const path = requestIn(w);
  const first = await errorOf(confirmOverCap(w1, path, reasonInput, w.runtime));
  expect(first).toMatchObject({
    code: 'NEEDS_HOUR_REASON',
    details: { maxGradingMinutes: 1080 },
  });
  const done = await confirmOverCap(w1, path, keep, w.runtime);
  expect(done).toMatchObject({ state: 'pending', version: 2 });
  expect(doc(w, path)).toMatchObject({
    workerConfirmed: true,
    confirmedMaxGradingMinutes: 1080,
    reasonCode: 'no_grading_assigned',
    otherCampusJob: 'no',
  });
  expect(types(w)).toContain('overcap.confirmed');
  const approved = await decideOverCap(ADMIN, path, APPROVE, 2, w.runtime);
  expect(approved).toMatchObject({ state: 'approved', allocatedMinutes: 1080 });
  expect(w.store.at(ledgerOf('w1'))).toMatchObject({
    allocatedByUnit: { u1: 1080 },
    workMinutes: 120,
  });
  expect(bookingDoc(w, 'w1')).toMatchObject({ pending: [] });
  expect((bookingDoc(w, 'w1')?.['assignments'] as unknown[])[0]).toMatchObject({ minutes: 120 });
  expect(w.store.at(assignmentOf(1))).toMatchObject({ assigneeId: 'w1' });
  expect(w.store.paths(`${UNIT_PATH}/drops/`)).toEqual([]);
});

it('[R-HRS-052] Release: the slot is released with hours_limit, never as a drop, and reopens', async () => {
  const { w } = await movedOver();
  const path = requestIn(w);
  const done = await withdrawOverCap(w1, path, w.runtime);
  expect(done).toMatchObject({ state: 'withdrawn' });
  expect(w.store.at(slotPath(1))).toMatchObject({ state: 'open' });
  expect(w.store.at(assignmentOf(1))).toMatchObject({ assigneeId: null });
  expect(bookingDoc(w, 'w1')).toMatchObject({ assignments: [], pending: [] });
  const release = trailDocs(w.store).audit.find((a) => a['action'] === 'slot.unassigned');
  expect(release).toMatchObject({ reason: 'hours_limit' });
  expect(w.store.paths(`${UNIT_PATH}/drops/`)).toEqual([]);
  expect(types(w)).toEqual(expect.arrayContaining(['overcap.withdrawn', 'slot.holdEnded']));
});

it('[R-HRS-052] the worker dropping the slot while it waits is Release, not a drop', async () => {
  const { w } = await movedOver();
  const done = await releaseSlot(w1, slotPath(1), w.runtime);
  expect(done).toMatchObject({ state: 'open', existing: false });
  expect(doc(w, requestIn(w))).toMatchObject({ state: 'withdrawn' });
  expect(w.store.paths(`${UNIT_PATH}/drops/`)).toEqual([]);
  expect(w.store.at(slotPath(1))).toMatchObject({ state: 'open' });
});

it('[R-HRS-052] no answer by the expiry releases the slot with hours_limit, never a drop, and tells both sides', async () => {
  const { w } = await movedOver();
  w.clock = NOW + DAY - 1;
  expect(await sweepOverCapRequests(UNIT_PATH, w.runtime)).toMatchObject({ expired: 0 });
  w.clock = NOW + DAY;
  expect(await sweepOverCapRequests(UNIT_PATH, w.runtime)).toMatchObject({ expired: 1 });
  expect(doc(w, requestIn(w))).toMatchObject({ state: 'expired', decidedBy: null });
  expect(w.store.at(slotPath(1))).toMatchObject({ state: 'open' });
  const release = trailDocs(w.store).audit.find((a) => a['action'] === 'slot.unassigned');
  expect(release).toMatchObject({ reason: 'hours_limit', actorId: 'system' });
  expect(w.store.paths(`${UNIT_PATH}/drops/`)).toEqual([]);
  expect(types(w)).toEqual(expect.arrayContaining(['overcap.expired', 'slot.holdEnded']));
});

it('[R-HRS-052] a worker who confirmed but whose coordinator never answered is released at the expiry too', async () => {
  const { w } = await movedOver();
  await confirmOverCap(w1, requestIn(w), keep, w.runtime);
  w.clock = NOW + DAY;
  await sweepOverCapRequests(UNIT_PATH, w.runtime);
  expect(w.store.at(slotPath(1))).toMatchObject({ state: 'open' });
  expect(doc(w, requestIn(w))).toMatchObject({ state: 'expired' });
});
