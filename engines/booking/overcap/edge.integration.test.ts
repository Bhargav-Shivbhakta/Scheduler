import { expect, it } from 'vitest';
import { processSlot } from '../change-slot';
import { claimSlot } from '../claim';
import { releaseSlot } from '../release';
import {
  bookingOf,
  ctxOf,
  DAY,
  EVENT_PATH,
  ledgerOf,
  NOW,
  slotPath,
  UNIT_PATH,
} from '../testing.fakes';
import {
  ask,
  bookingDoc,
  cancelEventNow,
  doc,
  moveEvent,
  movedOver,
  overWorld,
  requestIn,
} from './testing.fakes';

type W = ReturnType<typeof overWorld>;
const w1 = ctxOf('w1');
const tamper = (w: W, path: string, patch: Record<string, unknown>) =>
  w.store.seed(path, { ...(w.store.at<Record<string, unknown>>(path) ?? {}), ...patch });
const ended = (w: W) => tamper(w, requestIn(w), { state: 'withdrawn' });

// a request that ran out leaves nothing behind that a later move, cancel or drop could trip on (T-49 (1))
/** w1 asked, the request ran out, and w1 (now with room) claimed the same slot the ordinary way. */
async function expiredThenClaimed() {
  const w = overWorld();
  await ask(w);
  const stale = (bookingDoc(w, 'w1')?.['pending'] as object[])[0] as Record<string, unknown>;
  w.clock = NOW + DAY;
  tamper(w, `${UNIT_PATH}/memberships/w1`, { defaultGradingMinutesPerWeek: 100 });
  await claimSlot(w1, slotPath(1), w.runtime);
  return { w, stale };
}

it('[R-HRS-057] the claim that follows an expired request drops its reference and ends it as expired', async () => {
  const { w } = await expiredThenClaimed();
  expect(bookingDoc(w, 'w1')).toMatchObject({
    pending: [],
    assignments: [{ slotPath: slotPath(1) }],
  });
  expect(doc(w, requestIn(w))).toMatchObject({ state: 'expired' });
  expect(w.store.at(`${slotPath(1)}/private/requestHold`)).toBeUndefined();
});

it('[R-HRS-057] after an expired request and a normal claim, a move still moves the hours', async () => {
  const { w } = await expiredThenClaimed();
  const out = await moveEvent(w, 60_000, 90);
  expect(out).toMatchObject({ outcome: 'completed', moved: 1, released: 0, requested: 0 });
  expect(bookingDoc(w, 'w1')).toMatchObject({ pending: [], assignments: [{ minutes: 120 }] });
  expect(w.store.at<{ workMinutes: number }>(ledgerOf('w1'))?.workMinutes).toBe(120);
});

it('[R-HRS-057] after an expired request and a normal claim, a cancel cancels the slot and returns the hours', async () => {
  const { w } = await expiredThenClaimed();
  await cancelEventNow(w);
  expect(w.store.at(slotPath(1))).toMatchObject({ state: 'cancelled' });
  expect(w.store.at<{ workMinutes: number }>(ledgerOf('w1'))?.workMinutes).toBe(0);
});

it('[R-HRS-057] after an expired request and a normal claim, a drop works', async () => {
  const { w } = await expiredThenClaimed();
  await releaseSlot(w1, slotPath(1), w.runtime);
  expect(w.store.at(slotPath(1))).toMatchObject({ state: 'open' });
  expect(bookingDoc(w, 'w1')).toMatchObject({ pending: [], assignments: [] });
});

it('[R-HRS-057] a stale claim reference left on the record is never taken for a kept slot', async () => {
  for (const act of ['move', 'cancel', 'drop'] as const) {
    const { w, stale } = await expiredThenClaimed();
    tamper(w, bookingOf('w1'), { pending: [stale] });
    if (act === 'move') await moveEvent(w, 60_000, 90);
    if (act === 'cancel') await cancelEventNow(w);
    if (act === 'drop') await releaseSlot(w1, slotPath(1), w.runtime);
    expect(bookingDoc(w, 'w1')).toMatchObject({ pending: [] });
  }
});

it('a kept slot whose request already ended cannot be told apart from a lost one, and is left alone', async () => {
  const { w } = await movedOver();
  ended(w);
  await cancelEventNow(w);
  expect(w.store.at(slotPath(1))).toMatchObject({ state: 'assigned' });
});

it('a second move leaves a kept slot alone when its request already ended', async () => {
  const { w } = await movedOver();
  ended(w);
  await moveEvent(w, 60_000, 90);
  expect(w.store.at(slotPath(1))).toMatchObject({ state: 'assigned' });
});

it('[R-HRS-058] a retry of the same event version does nothing to a waiting request', async () => {
  const { w } = await movedOver();
  const pending = bookingDoc(w, 'w1')?.['pending'] as { eventVersion: number }[];
  const version = pending[0]?.eventVersion as number;
  tamper(w, EVENT_PATH, { status: 'changing', version });
  const out = await w.runtime.transact((scope) => processSlot(scope, slotPath(1), version));
  expect(out).toBe('skipped');
  expect(doc(w, requestIn(w))).toMatchObject({ state: 'awaiting_worker' });
});

it('a held slot whose request already ended is left alone by a move', async () => {
  const w = overWorld();
  const r = await ask(w);
  ended(w);
  await moveEvent(w, 0, 60);
  expect(w.store.at(`${r.slotPath}/private/requestHold`)).toBeDefined();
});
