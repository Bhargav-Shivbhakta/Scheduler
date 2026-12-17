import { describe, expect, it } from 'vitest';
import { claimSlot } from './claim';
import { releaseSlot } from './release';
import {
  assignmentOf,
  bookingOf,
  codeOf,
  ctxOf,
  DAY,
  iso,
  ledgerOf,
  makeWorld,
  NOW,
  slotDoc,
  slotPath,
  START,
  UNIT_PATH,
} from './testing.fakes';
import type { World } from './testing.fakes';

const [w1, w2] = [ctxOf('w1'), ctxOf('w2')];
const dropOf = (at: string, late: boolean) => ({
  eventId: 'e1',
  slotId: 's1',
  personId: 'w1',
  unitId: 'u1',
  termId: 't1',
  at,
  late,
});
const drops = (w: World) => w.store.paths(`${UNIT_PATH}/drops/`).map((p) => w.store.at(p));

async function claimed(): Promise<World> {
  const w = makeWorld(['w1', 'w2'], 1);
  await claimSlot(w1, slotPath(1), w.runtime);
  return w;
}

describe('releaseSlot (1/3)', () => {
  it('[R-DRP-001] lets the assignee drop while the event is locked and not started', async () => {
    const w = await claimed();
    const r = await releaseSlot(w1, slotPath(1), w.runtime);
    expect(r).toMatchObject({ state: 'open', version: 3, existing: false });
    expect(w.store.at(slotPath(1))).toMatchObject({ state: 'open', held: false });
  });

  it('[R-DRP-004] reduces the booking record and the ledger in the same transaction', async () => {
    const w = await claimed();
    await releaseSlot(w1, slotPath(1), w.runtime);
    expect(w.store.at(bookingOf('w1'))).toMatchObject({ assignments: [], version: 3 });
    expect(w.store.at(ledgerOf('w1'))).toMatchObject({ workMinutes: 0, entries: [] });
    expect(w.store.at(assignmentOf(1))).toEqual({
      assigneeId: null,
      hostIds: ['h1'],
      claimedAt: null,
    });
  });

  it('[R-DRP-004] changes nothing at all when the ledger step fails', async () => {
    const w = await claimed();
    w.store.seed(ledgerOf('w1'), { ...w.store.at(ledgerOf('w1')), workMinutes: 5 });
    const before = JSON.stringify([...w.store.docs]);
    expect(await codeOf(releaseSlot(w1, slotPath(1), w.runtime))).toBe('LEDGER_INVALID');
    expect(JSON.stringify([...w.store.docs])).toBe(before);
  });

  it('[R-DRP-005] records a drop less than 24 hours before the start as late', async () => {
    const w = await claimed();
    w.clock = START - 23 * 3_600_000;
    await releaseSlot(w1, slotPath(1), w.runtime);
    expect(drops(w)).toEqual([dropOf(iso(w.clock), true)]);
  });
});

describe('releaseSlot (2/3)', () => {
  it('[R-DRP-010] stores one drop record with event, slot, person, time and late flag', async () => {
    const w = await claimed();
    await releaseSlot(w1, slotPath(1), w.runtime);
    expect(drops(w)).toEqual([dropOf(iso(NOW), false)]);
  });

  it('[R-DRP-005] a drop exactly 24 hours before the start is not late', async () => {
    const w = await claimed();
    w.clock = START - DAY;
    await releaseSlot(w1, slotPath(1), w.runtime);
    expect(drops(w)[0]).toMatchObject({ late: false });
  });

  it('[R-DRP-002] refuses a drop once the event has started', async () => {
    const w = await claimed();
    w.clock = START;
    expect(await codeOf(releaseSlot(w1, slotPath(1), w.runtime))).toBe('EVENT_STARTED');
    expect(w.store.at(slotPath(1))).toMatchObject({ state: 'assigned' });
  });

  it('refuses a drop while the event is changing or no longer locked', async () => {
    for (const [status, code] of [
      ['changing', 'EVENT_CHANGING'],
      ['cancelled', 'EVENT_NOT_LOCKED'],
    ] as const) {
      const w = await claimed();
      w.store.seed('orgs/o1/units/u1/events/e1', {
        ...w.store.at('orgs/o1/units/u1/events/e1'),
        status,
      });
      expect(await codeOf(releaseSlot(w1, slotPath(1), w.runtime))).toBe(code);
    }
  });
});

describe('releaseSlot (3/3)', () => {
  it('[R-DRP-011] dropping a slot you no longer hold returns its current state and writes nothing', async () => {
    const w = await claimed();
    await releaseSlot(w1, slotPath(1), w.runtime);
    const commits = w.store.commits.length;
    const again = await releaseSlot(w1, slotPath(1), w.runtime);
    expect(again).toMatchObject({ state: 'open', existing: true });
    expect(w.store.commits.length).toBe(commits);
    expect(drops(w)).toHaveLength(1);
  });

  it('never lets a worker drop someone else’s slot', async () => {
    const w = await claimed();
    const r = await releaseSlot(w2, slotPath(1), w.runtime);
    expect(r).toMatchObject({ state: 'assigned', existing: true });
    expect(w.store.at(assignmentOf(1))).toMatchObject({ assigneeId: 'w1' });
    expect(w.store.at(ledgerOf('w1'))).toMatchObject({ workMinutes: 90 });
    expect(drops(w)).toEqual([]);
  });

  it('[R-CLM-034] refuses a caller outside the unit, and a checked-in slot cannot be dropped', async () => {
    const w = await claimed();
    expect(await codeOf(releaseSlot(ctxOf('w1', 'worker', 'o2'), slotPath(1), w.runtime))).toBe(
      'NOT_AUTHORIZED',
    );
    w.store.seed(slotPath(1), slotDoc({ state: 'checked_in', version: 2 }));
    expect(await codeOf(releaseSlot(w1, slotPath(1), w.runtime))).toBe('SLOT_STATE');
  });

  it('refuses a booking record that does not list the slot', async () => {
    const w = await claimed();
    w.store.seed(bookingOf('w1'), { ...w.store.at(bookingOf('w1')), assignments: [] });
    expect(await codeOf(releaseSlot(w1, slotPath(1), w.runtime))).toBe('RECORD_INVALID');
  });
});

describe('releaseSlot reports whether the drop was late', () => {
  it('[R-API-013] says late: false for an early drop, late: true inside the late window, false for a non-assignee', async () => {
    const early = await claimed();
    expect(await releaseSlot(w1, slotPath(1), early.runtime)).toMatchObject({ late: false });
    const late = await claimed();
    late.clock = START - 2 * 3_600_000;
    expect(await releaseSlot(w1, slotPath(1), late.runtime)).toMatchObject({ late: true });
    const other = await claimed();
    expect(await releaseSlot(w2, slotPath(1), other.runtime)).toMatchObject({
      existing: true,
      late: false,
    });
  });
});
