import { expect, it } from 'vitest';
import { claimAny } from '../claim-any';
import { releaseAllForPerson } from '../remove-person';
import { releaseSlot } from '../release';
import {
  bookingOf,
  ctxOf,
  DAY,
  EVENT_PATH,
  iso,
  ledgerOf,
  personOf,
  slotPath,
  START,
  trailDocs,
  UNIT_PATH,
} from '../testing.fakes';
import { decideOverCap } from './decide';
import {
  ADMIN,
  APPROVE,
  ask,
  bookingDoc,
  cancelEventNow,
  doc,
  moveEvent,
  overWorld,
} from './testing.fakes';

const w1 = ctxOf('w1');
const types = (w: ReturnType<typeof overWorld>) => trailDocs(w.store).events.map((e) => e['type']);
const ledger = (w: ReturnType<typeof overWorld>, week = '2027-W10') =>
  w.store.at<{ allocatedByUnit: Record<string, number>; workMinutes: number; entries: unknown[] }>(
    ledgerOf('w1', week),
  );

// a change to the event or the roster ends the request (R-HRS-058)
it('[R-HRS-058] an event move voids the request and reopens its slot', async () => {
  const w = overWorld();
  const r = await ask(w);
  const outcome = await moveEvent(w, DAY, 60);
  expect(outcome).toMatchObject({ outcome: 'completed', released: 1 });
  expect(doc(w, r.requestPath)).toMatchObject({ state: 'voided', endReason: 'event_moved' });
  expect(w.store.at(r.slotPath)).toMatchObject({ state: 'open', held: false });
  expect(bookingDoc(w, 'w1')).toMatchObject({ pending: [] });
  expect(types(w)).toEqual(expect.arrayContaining(['overcap.voided', 'slot.holdEnded']));
});

it('[R-HRS-058] a cancelled event voids it and cancels the slot', async () => {
  const w = overWorld();
  const r = await ask(w);
  await cancelEventNow(w);
  expect(doc(w, r.requestPath)).toMatchObject({ state: 'voided', endReason: 'event_cancelled' });
  expect(w.store.at(r.slotPath)).toMatchObject({ state: 'cancelled', held: false });
  expect(types(w)).not.toContain('slot.holdEnded');
});

it('[R-HRS-058] removing the worker from the roster voids their open requests in that unit only', async () => {
  const w = overWorld();
  const r = await ask(w);
  const out = await releaseAllForPerson(personOf('w1'), UNIT_PATH, w.runtime);
  expect(out).toEqual({ released: 0, skipped: 0, voided: 1 });
  expect(doc(w, r.requestPath)).toMatchObject({ state: 'voided', endReason: 'roster_removed' });
  expect(w.store.at(r.slotPath)).toMatchObject({ state: 'open' });
  const again = await releaseAllForPerson(personOf('w1'), UNIT_PATH, w.runtime);
  expect(again.voided).toBe(0);
  void bookingOf;
});

it('[R-HRS-058] a request in another unit is left alone', async () => {
  const w = overWorld();
  await ask(w);
  const out = await releaseAllForPerson(personOf('w1'), 'orgs/o1/units/u2', w.runtime);
  expect(out).toEqual({ released: 0, skipped: 0, voided: 0 });
});

// an approved request and the paths that give hours back (T-31, T-33)
it('[R-HRS-049] dropping an approved slot restores the allocation and removes the work', async () => {
  const w = overWorld();
  const r = await ask(w);
  await decideOverCap(ADMIN, r.requestPath, APPROVE, 1, w.runtime);
  expect(ledger(w)).toMatchObject({ allocatedByUnit: { u1: 1110 }, workMinutes: 90 });
  await releaseSlot(w1, r.slotPath, w.runtime);
  expect(ledger(w)).toMatchObject({ allocatedByUnit: { u1: 1150 }, workMinutes: 0, entries: [] });
  expect(doc(w, r.requestPath)).toMatchObject({ state: 'approved' });
});

it('[R-HRS-049] moving an approved slot to another week restores this week’s allocation', async () => {
  const w = overWorld();
  const r = await ask(w);
  await decideOverCap(ADMIN, r.requestPath, APPROVE, 1, w.runtime);
  w.store.seed(ledgerOf('w1', '2027-W11'), {
    allocatedByUnit: { u1: 100 },
    workMinutes: 0,
    entries: [],
    version: 1,
  });
  const outcome = await moveEvent(w, 7 * DAY, 60);
  expect(outcome).toMatchObject({ outcome: 'completed', moved: 1 });
  expect(ledger(w)).toMatchObject({ allocatedByUnit: { u1: 1150 }, workMinutes: 0 });
  expect(ledger(w, '2027-W11')).toMatchObject({ workMinutes: 90 });
});

it('[R-HRS-049] removing the worker from the roster restores the allocation', async () => {
  const w = overWorld();
  const r = await ask(w);
  await decideOverCap(ADMIN, r.requestPath, APPROVE, 1, w.runtime);
  const out = await releaseAllForPerson(personOf('w1'), UNIT_PATH, w.runtime);
  expect(out).toEqual({ released: 1, skipped: 0, voided: 0 });
  expect(ledger(w)).toMatchObject({ allocatedByUnit: { u1: 1150 }, workMinutes: 0 });
});

it('[R-HRS-049] the cancelled event also gives the hours back, and an approval never raised any allocation', async () => {
  const w = overWorld();
  const r = await ask(w);
  await decideOverCap(ADMIN, r.requestPath, APPROVE, 1, w.runtime);
  expect(ledger(w)?.allocatedByUnit['u1']).toBeLessThanOrEqual(1150);
  await cancelEventNow(w);
  expect(ledger(w)).toMatchObject({ allocatedByUnit: { u1: 1150 }, workMinutes: 0 });
});

it('a declined request leaves the worker free to claim the slot again once they have room', async () => {
  const w = overWorld();
  const r = await ask(w);
  await decideOverCap(
    ADMIN,
    r.requestPath,
    { kind: 'decline', reason: 'hours_not_reducible' },
    1,
    w.runtime,
  );
  w.store.seedMember(`${UNIT_PATH}/memberships/w1`, {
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
    defaultGradingMinutesPerWeek: 100,
  });
  expect(await claimAny(w1, EVENT_PATH, w.runtime)).toMatchObject({ state: 'assigned' });
  void iso;
  void slotPath;
  void START;
});
