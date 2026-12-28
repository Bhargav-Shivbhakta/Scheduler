import { expect, it } from 'vitest';
import { applyEventChange } from '../change';
import { claimSlot } from '../claim';
import {
  ctxOf,
  DAY,
  EVENT_PATH,
  ledgerOf,
  NOW,
  seedEvent,
  slotPath,
  START,
  trailDocs,
  UNIT_PATH,
} from '../testing.fakes';
import { bookingDoc, cancelEventNow, doc, moveEvent, movedOver, requestIn } from './testing.fakes';

const w1 = ctxOf('w1');
const types = (w: Parameters<typeof requestIn>[0]) =>
  trailDocs(w.store).events.map((e) => e['type']);

it('[R-HRS-055] with requests switched off, the move releases with hours_limit as before', async () => {
  const { w, outcome } = await movedOver({ enabled: false });
  expect(outcome).toMatchObject({ released: 1, requested: 0 });
  expect(w.store.paths(`${UNIT_PATH}/overcapRequests/`)).toEqual([]);
  expect(trailDocs(w.store).audit.find((a) => a['action'] === 'slot.unassigned')).toMatchObject({
    reason: 'hours_limit',
  });
});

it('[R-HRS-054] with under 60 minutes to the expiry no request is made and the slot is released', async () => {
  const w = (await movedOver({ enabled: false })).w;
  void w;
  const late = (await import('./testing.fakes')).overWorld({ grading: 1100 });
  await claimSlot(w1, slotPath(1), late.runtime);
  late.clock = START - 24 * 3_600_000 - 59 * 60_000; // expiry would be 59 minutes away
  const outcome = await moveEvent(late, 0, 90);
  expect(outcome).toMatchObject({ released: 1, requested: 0 });
  expect(late.store.paths(`${UNIT_PATH}/overcapRequests/`)).toEqual([]);
});

it('[R-HRS-057] a worker with another open request that week is released rather than given a second', async () => {
  const { overWorld } = await import('./testing.fakes');
  const w = overWorld({ grading: 1100 });
  await claimSlot(w1, slotPath(1), w.runtime);
  const b = bookingDoc(w, 'w1') as { pending: unknown[] };
  w.store.seed(`orgs/o1/people/w1/booking/t1`, {
    ...b,
    pending: [
      {
        slotPath: 'orgs/o1/units/u1/events/e8/slots/s1',
        unitId: 'u1',
        eventId: 'e8',
        startsAt: START + DAY,
        endsAt: START + DAY + 60_000,
        minutes: 60,
        bufferMinutes: 15,
        eventVersion: 1,
        requestPath: `${UNIT_PATH}/overcapRequests/other`,
        weekKey: '2027-W10',
        expiresAt: NOW + DAY,
        origin: 'claim',
      },
    ],
  });
  seedEvent(w.store, 'e8', START + DAY, 1);
  expect(await moveEvent(w, 0, 90)).toMatchObject({ released: 1, requested: 0 });
});

it('[R-HRS-057] a request that could never be approved is not made: the move releases', async () => {
  const { overWorld } = await import('./testing.fakes');
  const w = overWorld({ grading: 1100 });
  await claimSlot(w1, slotPath(1), w.runtime);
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
    defaultGradingMinutesPerWeek: 1100,
  });
  w.store.seed(ledgerOf('w1'), {
    allocatedByUnit: { u1: 5, u2: 1100 },
    workMinutes: 90,
    entries: [{ slotPath: slotPath(1), unitId: 'u1', minutes: 90 }],
    version: 1,
  });
  expect(await moveEvent(w, 0, 90)).toMatchObject({ released: 1, requested: 0 });
});

it('[R-EXM-018] applying the same change again does nothing twice', async () => {
  const { w } = await movedOver();
  const before = JSON.stringify([...w.store.docs]);
  const version = (w.store.at(EVENT_PATH) as { version: number }).version - 1;
  const id = trailDocs(w.store).events.length;
  expect(id).toBeGreaterThan(0);
  const again = await applyEventChange(EVENT_PATH, version, {
    ...w.runtime,
    domainEventId: 'again',
  });
  expect(again).toMatchObject({ outcome: 'skipped', requested: 0 });
  expect(JSON.stringify([...w.store.docs])).toBe(before);
});

// a change that arrives while a request waits (R-HRS-058)
it('[R-HRS-058] a second move voids the waiting request and releases the slot with event_moved', async () => {
  const { w } = await movedOver();
  const outcome = await moveEvent(w, DAY, 90);
  expect(outcome).toMatchObject({ released: 1, requested: 0 });
  expect(doc(w, requestIn(w))).toMatchObject({ state: 'voided', endReason: 'event_moved' });
  expect(w.store.at(slotPath(1))).toMatchObject({ state: 'open' });
  expect(trailDocs(w.store).audit.find((a) => a['action'] === 'slot.unassigned')).toMatchObject({
    reason: 'event_moved',
  });
  expect(w.store.paths(`${UNIT_PATH}/drops/`)).toEqual([]);
});

it('[R-HRS-058] a cancelled event voids it and cancels the slot', async () => {
  const { w } = await movedOver();
  await cancelEventNow(w);
  expect(doc(w, requestIn(w))).toMatchObject({ state: 'voided', endReason: 'event_cancelled' });
  expect(w.store.at(slotPath(1))).toMatchObject({ state: 'cancelled' });
  expect(bookingDoc(w, 'w1')).toMatchObject({ assignments: [], pending: [] });
  expect(types(w)).toContain('overcap.voided');
});
