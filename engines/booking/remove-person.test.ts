import { describe, expect, it } from 'vitest';
import { claimSlot } from './claim';
import { releaseAllForPerson } from './remove-person';
import {
  assignmentOf,
  bookingOf,
  codeOf,
  ctxOf,
  DAY,
  iso,
  ledgerOf,
  makeWorld,
  personOf,
  seedEvent,
  slotDoc,
  slotPath,
  START,
  trailDocs,
  UNIT_PATH,
} from './testing.fakes';
import type { World } from './testing.fakes';

const w1 = ctxOf('w1');
const run = (w: World, person = personOf('w1'), unit = UNIT_PATH) =>
  releaseAllForPerson(person, unit, w.runtime);

async function twoSlots() {
  const w = makeWorld(['w1', 'w2'], 1);
  seedEvent(w.store, 'e2', START + 2 * DAY);
  await claimSlot(w1, slotPath(1), w.runtime);
  await claimSlot(w1, slotPath(1, 'e2'), w.runtime);
  return w;
}

describe('releaseAllForPerson (1/2)', () => {
  it('[R-DRP-013] frees every future slot the person holds in the unit, in one transaction per slot', async () => {
    const w = await twoSlots();
    const before = w.attempts;
    expect(await run(w)).toEqual({ released: 2, skipped: 0, voided: 0 });
    expect(w.attempts - before).toBe(1 + 2 + 1); // the list, one per slot, then the open requests
    for (const p of [slotPath(1), slotPath(1, 'e2')])
      expect(w.store.at(p)).toMatchObject({ state: 'open' });
    expect(w.store.at(assignmentOf(1))).toMatchObject({ assigneeId: null });
    expect(w.store.at(bookingOf('w1'))).toMatchObject({ assignments: [] });
    expect(w.store.at(ledgerOf('w1'))).toMatchObject({ workMinutes: 0 });
    expect(w.store.paths(`${UNIT_PATH}/drops/`)).toEqual([]);
    const out = trailDocs(w.store).audit.filter((a) => a['action'] === 'slot.unassigned');
    expect(out.map((a) => a['reason'])).toEqual(['roster_removal', 'roster_removal']);
  });

  it('is idempotent: a second call finds nothing to do and writes nothing', async () => {
    const w = await twoSlots();
    await run(w);
    const commits = w.store.commits.length;
    expect(await run(w)).toEqual({ released: 0, skipped: 0, voided: 0 });
    expect(w.store.commits.length).toBe(commits);
  });

  it('leaves other units, other people and slots that already started alone', async () => {
    const w = await twoSlots();
    const doc = w.store.at<{ assignments: object[] }>(bookingOf('w1')) as { assignments: object[] };
    const foreign = {
      ...doc.assignments[0],
      slotPath: 'orgs/o1/units/u2/events/e9/slots/s1',
      unitId: 'u2',
    };
    w.store.seed(bookingOf('w1'), { ...doc, assignments: [...doc.assignments, foreign] });
    w.clock = START + DAY;
    expect(await run(w)).toEqual({ released: 1, skipped: 0, voided: 0 });
    expect(w.store.at(slotPath(1))).toMatchObject({ state: 'assigned' });
    expect(w.store.at(slotPath(1, 'e2'))).toMatchObject({ state: 'open' });
    expect(w.store.at(bookingOf('w1'))).toMatchObject({
      assignments: [{ slotPath: slotPath(1) }, { unitId: 'u2' }],
    });
  });
});

describe('releaseAllForPerson (2/2)', () => {
  it('[R-CLM-034] skips a slot that someone else now holds, and one already checked in', async () => {
    const w = await twoSlots();
    w.store.seed(assignmentOf(1), {
      assigneeId: 'w2',
      hostIds: ['h1'],
      claimedAt: iso(w.clock),
      holdBy: null,
    });
    w.store.seed(
      slotPath(1, 'e2'),
      slotDoc({
        state: 'checked_in',
        eventId: 'e2',
        startsAt: iso(START + 2 * DAY),
        endsAt: iso(START + 2 * DAY + 3_600_000),
      }),
    );
    expect(await run(w)).toEqual({ released: 0, skipped: 2, voided: 0 });
    expect(w.store.at(slotPath(1, 'e2'))).toMatchObject({ state: 'checked_in' });
  });

  it('[R-CLM-033] validates its paths and refuses a unit of another organization', async () => {
    const w = makeWorld(['w1']);
    expect(await codeOf(run(w, 'orgs/o1/people'))).toBe('INVALID_INPUT');
    expect(await codeOf(run(w, personOf('w1'), 'orgs/o1/units'))).toBe('INVALID_INPUT');
    expect(await codeOf(run(w, personOf('w1'), 'orgs/o2/units/u1'))).toBe('INVALID_INPUT');
    expect(await run(w)).toEqual({ released: 0, skipped: 0, voided: 0 });
  });
});
