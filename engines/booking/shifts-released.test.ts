import { expect, it } from 'vitest';
import { matchesCatalog } from '../audit';
import { claimSlot } from './claim';
import { releaseAllForPerson } from './remove-person';
import { announceShiftsReleased } from './shifts-released';
import {
  ctxOf,
  DAY,
  iso,
  makeWorld,
  personOf,
  seedEvent,
  slotPath,
  START,
  trailDocs,
  UNIT_PATH,
} from './testing.fakes';

const notice = { eventKey: 'ev1', closedTermId: 'tClosed' };
const shifts = (w: ReturnType<typeof makeWorld>) =>
  trailDocs(w.store).events.filter((e) => e['type'] === 'person.shiftsReleased');

it('[R-NOT-034] announces the term and the start of each released shift once, in the catalog shape', async () => {
  const w = makeWorld(['w1'], 1);
  seedEvent(w.store, 'e2', START + 2 * DAY);
  await claimSlot(ctxOf('w1'), slotPath(1), w.runtime);
  await claimSlot(ctxOf('w1'), slotPath(1, 'e2'), w.runtime);
  const run = () => releaseAllForPerson(personOf('w1'), UNIT_PATH, w.runtime, notice);
  expect(await run()).toEqual({ released: 2, skipped: 0, voided: 0 });
  const [event] = shifts(w);
  expect(matchesCatalog('person.shiftsReleased', event?.['payload'])).toBe(true);
  expect(event?.['payload']).toMatchObject({
    orgPath: 'orgs/o1',
    personId: 'w1',
    unitId: 'u1',
    termId: 't1',
    startsAt: [iso(START), iso(START + 2 * DAY)],
  });
  expect(await run()).toEqual({ released: 0, skipped: 0, voided: 0 });
  expect(shifts(w)).toHaveLength(1);
});

it('[R-NOT-034] with nothing to release it still announces, with an empty list and the closed membership term', async () => {
  const w = makeWorld(['w1'], 1);
  await releaseAllForPerson(personOf('w1'), UNIT_PATH, w.runtime, notice);
  expect(shifts(w)[0]?.['payload']).toMatchObject({ termId: 'tClosed', startsAt: [] });
});

it('[R-NOT-034] announces nothing when the caller gives no notice key', async () => {
  const w = makeWorld(['w1'], 1);
  await releaseAllForPerson(personOf('w1'), UNIT_PATH, w.runtime);
  expect(shifts(w)).toEqual([]);
});

async function threeShifts() {
  const w = makeWorld(['w1'], 1);
  seedEvent(w.store, 'e2', START + 2 * DAY);
  seedEvent(w.store, 'e3', START + 3 * DAY);
  for (const e of ['e1', 'e2', 'e3']) await claimSlot(ctxOf('w1'), slotPath(1, e), w.runtime);
  return w;
}

it('[R-NOT-039] a run that fails part-way and is retried still reports every planned shift, once', async () => {
  const w = await threeShifts();
  // Transaction 1 plans, 2 and 3 release the first two shifts; the fourth (the last release) fails.
  const first = w.attempts;
  const failing = {
    ...w.runtime,
    transact: <T>(fn: Parameters<typeof w.runtime.transact<T>>[0]) =>
      w.attempts - first === 3 ? Promise.reject(new Error('boom')) : w.runtime.transact(fn),
  };
  await expect(releaseAllForPerson(personOf('w1'), UNIT_PATH, failing, notice)).rejects.toThrow();
  expect(w.store.at(slotPath(1, 'e3'))).toMatchObject({ state: 'assigned' });
  expect(shifts(w)).toEqual([]); // nothing announced from a half-done run
  // The retry finds the saved plan: it frees only what is left but reports all three.
  expect(await releaseAllForPerson(personOf('w1'), UNIT_PATH, w.runtime, notice)).toEqual({
    released: 1,
    skipped: 0,
    voided: 0,
  });
  expect(shifts(w)).toHaveLength(1);
  expect(shifts(w)[0]?.['payload']).toMatchObject({
    startsAt: [iso(START), iso(START + 2 * DAY), iso(START + 3 * DAY)],
  });
  expect(matchesCatalog('person.shiftsReleased', shifts(w)[0]?.['payload'])).toBe(true);
});

it('[R-NOT-039] a planned shift that could not be freed (already checked in) is not reported as released', async () => {
  const w = await threeShifts();
  w.store.seed(slotPath(1, 'e2'), {
    ...(w.store.at(slotPath(1, 'e2')) as object),
    state: 'checked_in',
  });
  expect(await releaseAllForPerson(personOf('w1'), UNIT_PATH, w.runtime, notice)).toEqual({
    released: 2,
    skipped: 1,
    voided: 0,
  });
  expect(shifts(w)[0]?.['payload']).toMatchObject({ startsAt: [iso(START), iso(START + 3 * DAY)] });
});

it('[R-NOT-041] the term of the notice is the term of the earliest shift freed, whatever the order', async () => {
  const w = makeWorld(['w1'], 1);
  const later = { startsAt: START + 5 * DAY, termId: 'tLater' };
  const earlier = { startsAt: START + DAY, termId: 'tEarlier' };
  await announceShiftsReleased(w.runtime, 'o1', 'w1', 'u1', [later, earlier], notice);
  expect(shifts(w)[0]?.['payload']).toMatchObject({
    termId: 'tEarlier',
    startsAt: [iso(START + DAY), iso(START + 5 * DAY)],
  });
});

it('[R-NOT-039] refuses an unusable removal key, and a saved plan that is damaged is never guessed at', async () => {
  const w = await threeShifts();
  const run = (key: string) =>
    releaseAllForPerson(personOf('w1'), UNIT_PATH, w.runtime, { ...notice, eventKey: key });
  await expect(run('../x')).rejects.toThrow('removal key');
  for (const damaged of [{}, { slots: [{ slotPath: 'p' }] }, { slots: 'x' }]) {
    w.store.seed('orgs/o1/removalPlans/bad', damaged);
    await expect(run('bad')).rejects.toThrow('removal plan');
  }
  expect(w.store.at(slotPath(1))).toMatchObject({ state: 'assigned' }); // nothing was freed
});
