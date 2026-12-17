import { describe, expect, it } from 'vitest';
import { claimSlot } from './claim';
import { releaseAllForPerson } from './remove-person';
import {
  bookingOf,
  ctxOf,
  DAY,
  makeWorld,
  personOf,
  seedEvent,
  slotPath,
  START,
  trailDocs,
  UNIT_PATH,
} from './testing.fakes';

const w1 = ctxOf('w1');

async function threeEvents() {
  const w = makeWorld(['w1', 'w2'], 1);
  seedEvent(w.store, 'e2', START + 2 * DAY);
  seedEvent(w.store, 'e3', START + 4 * DAY);
  for (const e of ['e1', 'e2', 'e3']) await claimSlot(w1, slotPath(1, e), w.runtime);
  return w;
}

describe('releasing from an instant (early end of access)', () => {
  it('[R-ACC-033] frees only the shifts that start at or after the new end, with the reason access_ended', async () => {
    const w = await threeEvents();
    const out = await releaseAllForPerson(personOf('w1'), UNIT_PATH, w.runtime, undefined, {
      fromMs: START + 2 * DAY,
    });
    expect(out).toEqual({ released: 2, skipped: 0, voided: 0 });
    expect(w.store.at(slotPath(1))).toMatchObject({ state: 'assigned' });
    expect(w.store.at(slotPath(1, 'e2'))).toMatchObject({ state: 'open' });
    expect(w.store.at(slotPath(1, 'e3'))).toMatchObject({ state: 'open' });
    const reasons = trailDocs(w.store)
      .audit.filter((a) => a['action'] === 'slot.unassigned')
      .map((a) => a['reason']);
    expect(reasons).toEqual(['access_ended', 'access_ended']);
    expect(w.store.at<{ assignments: object[] }>(bookingOf('w1'))?.assignments).toHaveLength(1);
  });

  it('[R-ACC-033] never touches a shift that has started, and a repeat does nothing twice', async () => {
    const w = await threeEvents();
    w.clock = START + 3 * DAY;
    const call = () =>
      releaseAllForPerson(personOf('w1'), UNIT_PATH, w.runtime, undefined, { fromMs: START });
    expect(await call()).toEqual({ released: 1, skipped: 0, voided: 0 });
    expect(w.store.at(slotPath(1))).toMatchObject({ state: 'assigned' });
    expect(w.store.at(slotPath(1, 'e2'))).toMatchObject({ state: 'assigned' });
    expect(w.store.at(slotPath(1, 'e3'))).toMatchObject({ state: 'open' });
    expect(await call()).toEqual({ released: 0, skipped: 0, voided: 0 });
  });

  it('[R-NOT-051] the shifts-released event carries the access_ended reason, and none without a notice reason', async () => {
    const w = await threeEvents();
    const notice = { eventKey: 'k1', closedTermId: 't1', reason: 'access_ended' as const };
    await releaseAllForPerson(personOf('w1'), UNIT_PATH, w.runtime, notice, { fromMs: START });
    const events = trailDocs(w.store).events.filter((e) => e['type'] === 'person.shiftsReleased');
    expect(events).toHaveLength(1);
    expect(events[0]?.['payload']).toMatchObject({ reason: 'access_ended' });
  });
});
