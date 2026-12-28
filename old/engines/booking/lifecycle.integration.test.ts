import { describe, expect, it } from 'vitest';
import { adminCancelEvent } from '../calendar';
import { applyEventChange } from './change';
import { claimSlot } from './claim';
import { createBookingPort } from './busy-port';
import { canTransition } from './lifecycle';
import { releaseSlot } from './release';
import { createSlotPort } from './slot-port';
import { ctxOf, domainEventId, EVENT_PATH, makeWorld, slotPath } from './testing.fakes';
import type { World } from './testing.fakes';
import type { SlotState } from './types';

const stateOf = (w: World, n: number): SlotState =>
  (w.store.at(slotPath(n)) as { state: SlotState }).state;

type Step = () => Promise<unknown>;

async function openThird(w: World) {
  const slots = createSlotPort(() => new Date(w.clock));
  await w.runtime.transact((s) => slots.openSlots(s.tx, EVENT_PATH, ['s3']));
}

async function cancelEvent(w: World) {
  const deps = (s: Parameters<Parameters<World['runtime']['transact']>[0]>[0]) => ({
    tx: s.tx,
    auditTx: s.auditTx,
    now: s.now,
    newId: s.newId,
    slots: createSlotPort(s.now),
    bookings: createBookingPort(s.now),
  });
  const { event } = await w.runtime.transact((s) =>
    adminCancelEvent(ctxOf('a1', 'unit_admin'), EVENT_PATH, 'schedule_change', 3, deps(s)),
  );
  await applyEventChange(EVENT_PATH, event.version, {
    ...w.runtime,
    domainEventId: domainEventId(w.store, 'event.cancelling'),
  });
}

/** Runs the steps and records every state change of slots 1 to 3 as `from>to`. */
async function changesOf(w: World, steps: Step[]): Promise<[SlotState, SlotState][]> {
  const seen: [SlotState, SlotState][] = [];
  for (const step of steps) {
    const before = [1, 2, 3].map((n) => stateOf(w, n));
    await step();
    [1, 2, 3].forEach((n, i) => {
      if (stateOf(w, n) !== before[i]) seen.push([before[i] as SlotState, stateOf(w, n)]);
    });
  }
  return seen;
}

describe('slot lifecycle through the real functions', () => {
  it('[R-EXM-041] every state change Booking makes follows the table', async () => {
    const w = makeWorld(['w1', 'w2'], 3);
    w.store.seed(slotPath(3), { ...w.store.at(slotPath(3)), state: 'closed' });
    const claim = (who: string, n: number) => () => claimSlot(ctxOf(who), slotPath(n), w.runtime);
    const seen = await changesOf(w, [
      claim('w1', 1),
      claim('w2', 2),
      () => releaseSlot(ctxOf('w1'), slotPath(1), w.runtime),
      claim('w1', 1),
      () => openThird(w),
      () => cancelEvent(w),
    ]);
    expect(seen.map(([a, b]) => `${a}>${b}`)).toEqual([
      'open>assigned',
      'open>assigned',
      'assigned>open',
      'open>assigned',
      'closed>open',
      'assigned>cancelled',
      'assigned>cancelled',
      'open>cancelled',
    ]);
    for (const [from, to] of seen) expect(canTransition(from, to), `${from} to ${to}`).toBe(true);
  });
});
