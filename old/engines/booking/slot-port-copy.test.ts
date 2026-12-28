import { describe, expect, it } from 'vitest';
import { claimSlot } from './claim';
import { createSlotPort } from './slot-port';
import {
  assignmentOf,
  codeOf,
  ctxOf,
  EVENT_PATH,
  iso,
  makeWorld,
  NOW,
  slotDoc,
  slotPath,
  START,
  END,
} from './testing.fakes';
import type { World } from './testing.fakes';

/** Runs a port call in one transaction of the fake store, as Calendar's callers do. */
async function run(
  w: World,
  fn: (tx: Parameters<Parameters<World['runtime']['transact']>[0]>[0]['tx']) => Promise<unknown>,
) {
  return w.runtime.transact((scope) => fn(scope.tx));
}
const port = (w: World) => createSlotPort(() => new Date(w.clock));

describe('SlotPort.openSlots and copyEventToSlots (1/3)', () => {
  it('[R-EXM-003] opens the named closed slots, leaves open ones, and refuses taken or missing ones', async () => {
    const w = makeWorld(['w1'], 2);
    w.store.seed(slotPath(1), slotDoc({ state: 'closed' }));
    await run(w, (tx) => port(w).openSlots(tx, EVENT_PATH, ['s1', 's2']));
    expect(w.store.at(slotPath(1))).toMatchObject({ state: 'open', version: 2 });
    expect(w.store.at(slotPath(2))).toMatchObject({ state: 'open', version: 1 });
    await claimSlot(ctxOf('w1'), slotPath(1), w.runtime);
    expect(await codeOf(run(w, (tx) => port(w).openSlots(tx, EVENT_PATH, ['s1'])))).toBe(
      'SLOT_STATE',
    );
    expect(await codeOf(run(w, (tx) => port(w).openSlots(tx, EVENT_PATH, ['s7'])))).toBe(
      'RECORD_INVALID',
    );
    expect(await codeOf(run(w, (tx) => port(w).openSlots(tx, EVENT_PATH, ['x1'])))).toBe(
      'INVALID_INPUT',
    );
    expect(await codeOf(run(w, (tx) => port(w).openSlots(tx, EVENT_PATH, 'no' as never)))).toBe(
      'INVALID_INPUT',
    );
  });
});

describe('SlotPort.openSlots and copyEventToSlots (2/3)', () => {
  const copy = {
    startsAt: iso(START + 3_600_000),
    endsAt: iso(END + 3_600_000),
    hostIds: ['h2'],
    locationIds: ['r2'],
    creditMinutes: 120,
    version: 4,
  };

  it('copies the event fields onto slots and hosts onto existing assignments only', async () => {
    const w = makeWorld(['w1'], 2);
    await claimSlot(ctxOf('w1'), slotPath(1), w.runtime);
    await run(w, (tx) => port(w).copyEventToSlots(tx, EVENT_PATH, ['s1', 's2'], copy));
    expect(w.store.at(slotPath(1))).toMatchObject({
      startsAt: copy.startsAt,
      creditMinutes: 120,
      locationIds: ['r2'],
      state: 'assigned',
      version: 3,
    });
    expect(w.store.at(assignmentOf(1))).toMatchObject({ assigneeId: 'w1', hostIds: ['h2'] });
    expect(w.store.at(assignmentOf(2))).toBeUndefined();
    expect(w.store.at(slotPath(2))).toMatchObject({ startsAt: copy.startsAt, state: 'open' });
  });

  it('validates the copy and refuses a missing slot', async () => {
    const w = makeWorld(['w1'], 1);
    const call = (v: object, ids: unknown = ['s1']) =>
      codeOf(run(w, (tx) => port(w).copyEventToSlots(tx, EVENT_PATH, ids as string[], v as never)));
    expect(await call({ ...copy, startsAt: 'x' })).toBe('INVALID_INPUT');
    expect(await call({ ...copy, creditMinutes: -1 })).toBe('INVALID_INPUT');
    expect(await call({ ...copy, version: 0.5 })).toBe('INVALID_INPUT');
    expect(await call({ ...copy, hostIds: [''] })).toBe('INVALID_INPUT');
    expect(await call({ ...copy, locationIds: [''] })).toBe('INVALID_INPUT');
    expect(await call(copy, ['s1', 's1', ...Array.from({ length: 41 }, () => 's2')])).toBe(
      'INVALID_INPUT',
    );
    expect(await call(copy, ['s9'])).toBe('RECORD_INVALID');
    expect(NOW).toBeGreaterThan(0);
  });
});

describe('SlotPort.openSlots and copyEventToSlots (3/3)', () => {
  it('refuses an invalid clock for the port', async () => {
    const w = makeWorld(['w1'], 1);
    const bad = createSlotPort(() => new Date('nope'));
    expect(await codeOf(run(w, (tx) => bad.openSlots(tx, EVENT_PATH, ['s1'])))).toBe(
      'INVALID_INPUT',
    );
  });
});
