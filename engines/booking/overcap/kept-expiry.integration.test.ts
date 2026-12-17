import { expect, it } from 'vitest';
import { claimAny } from '../claim-any';
import {
  ctxOf,
  DAY,
  errorOf,
  ledgerOf,
  NOW,
  seedEvent,
  slotPath,
  START,
  UNIT_PATH,
} from '../testing.fakes';
import { sweepOverCapRequests } from './sweep';
import { ask, bookingDoc, doc, movedOver, requestIn } from './testing.fakes';

const E2 = `${UNIT_PATH}/events/e2`;
const work = (w: Awaited<ReturnType<typeof movedOver>>['w']) =>
  w.store.at<{ workMinutes: number }>(ledgerOf('w1'))?.workMinutes;

// a kept slot whose request ran out is still a kept slot until its request ends (T-53 (1), (2))
it('[R-HRS-052] [R-HRS-060] after a move and its expiry, a new request keeps the kept slot, and the sweep ends it cleanly', async () => {
  const { w } = await movedOver();
  const moved = requestIn(w);
  expect(work(w)).toBe(0);
  seedEvent(w.store, 'e2', START + 7 * DAY, 1); // another week
  w.store.seed(ledgerOf('w1', '2027-W11'), {
    allocatedByUnit: { u1: 1150 },
    workMinutes: 0,
    entries: [],
    version: 1,
  });
  w.clock = NOW + DAY; // the moved request's expiry has passed; the sweep has not run yet
  const second = await ask(w, 'w1', {}, E2);
  expect(second.state).toBe('pending');
  const refs = bookingDoc(w, 'w1')?.['pending'] as { requestPath: string }[];
  expect(refs.map((r) => r.requestPath)).toContain(moved);
  expect(refs).toHaveLength(2);
  expect(work(w)).toBe(0);
  const out = await sweepOverCapRequests(UNIT_PATH, w.runtime);
  expect(out).toMatchObject({ expired: 1, failed: [] });
  expect(doc(w, moved)).toMatchObject({ state: 'expired' });
  expect(w.store.at(slotPath(1))).toMatchObject({ state: 'open' });
  expect(bookingDoc(w, 'w1')).toMatchObject({ assignments: [] });
  expect((bookingDoc(w, 'w1')?.['pending'] as unknown[]).length).toBe(1);
  expect(work(w)).toBe(0);
});

it('[R-HRS-057] a kept slot still counts for time conflicts after its request ran out, until the request ends', async () => {
  const { w } = await movedOver();
  seedEvent(w.store, 'e3', START, 1); // the same time as the kept slot
  w.clock = NOW + DAY;
  const e = await errorOf(claimAny(ctxOf('w1'), `${UNIT_PATH}/events/e3`, w.runtime));
  expect(e).toMatchObject({ code: 'NOT_ELIGIBLE', reason: 'TIME_CONFLICT' });
});

it('[R-HRS-057] a kept request that ran out still counts as the pending request of its week, until it ends', async () => {
  const { w } = await movedOver();
  seedEvent(w.store, 'e4', START + DAY, 1); // the same week, another day
  const ledger = ledgerOf('w1');
  w.store.seed(ledger, { ...w.store.at(ledger), allocatedByUnit: { u1: 1150 } });
  w.clock = NOW + DAY;
  const e = await errorOf(ask(w, 'w1', {}, `${UNIT_PATH}/events/e4`));
  expect(e).toMatchObject({ code: 'REQUEST_ALREADY_PENDING' });
});
