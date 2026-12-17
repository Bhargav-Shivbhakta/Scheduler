import { expect, it } from 'vitest';
import { matchesCatalog } from '../audit';
import { claimSlot } from './claim';
import { releaseAllForPerson } from './remove-person';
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
  expect(await run()).toEqual({ released: 2, skipped: 0 });
  const [event] = shifts(w);
  expect(matchesCatalog('person.shiftsReleased', event?.['payload'])).toBe(true);
  expect(event?.['payload']).toMatchObject({
    orgPath: 'orgs/o1',
    personId: 'w1',
    unitId: 'u1',
    termId: 't1',
    startsAt: [iso(START), iso(START + 2 * DAY)],
  });
  expect(await run()).toEqual({ released: 0, skipped: 0 });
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
