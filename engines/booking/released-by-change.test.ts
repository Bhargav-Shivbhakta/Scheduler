import { expect, it } from 'vitest';
import { adminCancelEvent, adminUpdateEvent } from '../calendar';
import type { CalendarDeps } from '../calendar';
import { applyEventChange } from './change';
import { claimSlot } from './claim';
import { createBookingPort } from './busy-port';
import { createSlotPort } from './slot-port';
import { releasedByChange } from './released-by-change';
import {
  ctxOf,
  DAY,
  domainEventId,
  EVENT_PATH,
  iso,
  makeWorld,
  seedEvent,
  slotPath,
  START,
} from './testing.fakes';
import type { World } from './testing.fakes';

const admin = ctxOf('a1', 'unit_admin');
const calendar = <T>(w: World, fn: (d: CalendarDeps) => Promise<T>) =>
  w.runtime.transact((s) =>
    fn({
      tx: s.tx,
      auditTx: s.auditTx,
      now: s.now,
      newId: s.newId,
      slots: createSlotPort(s.now),
      bookings: createBookingPort(s.now),
    }),
  );
const reader = (w: World) => w.runtime.snapshot(async (r) => r);
const note = async (w: World, pid: string) => releasedByChange(await reader(w), EVENT_PATH, pid);

it('[R-API-016] a cancelled event leaves each released worker a note with the reason', async () => {
  const w = makeWorld(['w1', 'w2', 'w3'], 2);
  await claimSlot(ctxOf('w1'), slotPath(1), w.runtime);
  await claimSlot(ctxOf('w2'), slotPath(2), w.runtime);
  const { event } = await calendar(w, (d) =>
    adminCancelEvent(admin, EVENT_PATH, 'schedule_change', 3, d),
  );
  const id = domainEventId(w.store, 'event.cancelling');
  await applyEventChange(EVENT_PATH, event.version, { ...w.runtime, domainEventId: id });
  expect(await note(w, 'w1')).toMatchObject({ reason: 'event_cancelled' });
  expect(await note(w, 'w2')).toMatchObject({ reason: 'event_cancelled' });
  expect(await note(w, 'w3')).toBeUndefined();
});

it('[R-API-016] a move that causes a time conflict leaves a note only for the released worker', async () => {
  const w = makeWorld(['w1', 'w2'], 2);
  seedEvent(w.store, 'e2', START + DAY);
  await claimSlot(ctxOf('w1'), slotPath(1), w.runtime);
  await claimSlot(ctxOf('w2'), slotPath(2), w.runtime);
  await claimSlot(ctxOf('w1'), slotPath(1, 'e2'), w.runtime);
  const patch = { startsAt: iso(START + DAY), endsAt: iso(START + DAY + 3_600_000) };
  const { event } = await calendar(w, (d) => adminUpdateEvent(admin, EVENT_PATH, patch, 3, d));
  const id = domainEventId(w.store, 'event.changed');
  await applyEventChange(EVENT_PATH, event.version, { ...w.runtime, domainEventId: id });
  expect(await note(w, 'w1')).toMatchObject({ reason: 'time_conflict' });
  expect(await note(w, 'w2')).toBeUndefined();
});

it('[R-API-016] a damaged note, a missing one and a bad path are not a release', async () => {
  const w = makeWorld(['w1'], 1);
  const r = await reader(w);
  w.store.seed('orgs/o1/people/w1/releasedByChange/e1', { reason: 5 });
  expect(await releasedByChange(r, EVENT_PATH, 'w1')).toBeUndefined();
  expect(await releasedByChange(r, EVENT_PATH, 'nobody')).toBeUndefined();
  await expect(releasedByChange(r, 'nope', 'w1')).rejects.toMatchObject({ code: 'INVALID_INPUT' });
});

it('[R-API-016] the note ends when the person gets a spot on the event again, and only theirs', async () => {
  const w = makeWorld(['w1', 'w2'], 2);
  const stale = { reason: 'event_moved', releasedAt: iso(START - DAY) };
  w.store.seed('orgs/o1/people/w1/releasedByChange/e1', stale);
  w.store.seed('orgs/o1/people/w2/releasedByChange/e1', stale);
  expect(await note(w, 'w1')).toEqual(stale);
  await claimSlot(ctxOf('w1'), slotPath(1), w.runtime);
  expect(await note(w, 'w1')).toBeUndefined();
  expect(await note(w, 'w2')).toEqual(stale);
});
