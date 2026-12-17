import { describe, expect, it } from 'vitest';
import type { SlotTemplate } from '../calendar';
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
  slotPath,
  START,
  END,
} from './testing.fakes';
import type { World } from './testing.fakes';

const view = (over: Partial<SlotTemplate> = {}): SlotTemplate => ({
  unitId: 'u1',
  eventId: 'e1',
  offeringId: 'off1',
  startsAt: iso(START),
  endsAt: iso(END),
  locationIds: ['r1'],
  creditMinutes: 90,
  previousCount: 0,
  ...over,
});

/** Runs a port call in one transaction of the fake store, as Calendar's callers do. */
async function run(
  w: World,
  fn: (tx: Parameters<Parameters<World['runtime']['transact']>[0]>[0]['tx']) => Promise<unknown>,
) {
  return w.runtime.transact((scope) => fn(scope.tx));
}
const port = (w: World) => createSlotPort(() => new Date(w.clock));
const fresh = () => {
  const w = makeWorld(['w1'], 0);
  w.store.docs.delete(EVENT_PATH);
  return w;
};

describe('SlotPort.createSlots (1/4)', () => {
  it('[R-STF-010] creates exactly n separate slot documents, all in the asked state', async () => {
    const w = fresh();
    await run(w, (tx) => port(w).createSlots(tx, EVENT_PATH, 3, view(), 'closed'));
    expect(w.store.paths(`${EVENT_PATH}/slots/`)).toEqual([slotPath(1), slotPath(2), slotPath(3)]);
    expect(w.store.at(slotPath(2))).toMatchObject({
      state: 'closed',
      unitId: 'u1',
      eventId: 'e1',
      creditMinutes: 90,
      holdUntil: null,
      closeOutBlocked: false,
      version: 1,
      locationIds: ['r1'],
      createdAt: iso(NOW),
      updatedBy: 'system',
    });
  });

  it('opens existing closed slots when asked for open, and adds new ones already open', async () => {
    const w = fresh();
    await run(w, (tx) => port(w).createSlots(tx, EVENT_PATH, 2, view(), 'closed'));
    await run(w, (tx) =>
      port(w).createSlots(tx, EVENT_PATH, 3, view({ previousCount: 2 }), 'open'),
    );
    expect(
      [1, 2, 3].map((n) => w.store.at<{ state: string; version: number }>(slotPath(n))),
    ).toMatchObject([
      { state: 'open', version: 2 },
      { state: 'open', version: 2 },
      { state: 'open', version: 1 },
    ]);
  });
});

describe('SlotPort.createSlots (2/4)', () => {
  it('rewrites the copied fields of existing slots and removes surplus ones', async () => {
    const w = fresh();
    await run(w, (tx) => port(w).createSlots(tx, EVENT_PATH, 3, view(), 'closed'));
    w.store.seed(assignmentOf(3), { assigneeId: null, hostIds: [], claimedAt: null, holdBy: 'x' });
    const moved = view({
      previousCount: 3,
      startsAt: iso(START + 60_000),
      endsAt: iso(END + 60_000),
      creditMinutes: 120,
    });
    await run(w, (tx) => port(w).createSlots(tx, EVENT_PATH, 1, moved, 'closed'));
    expect(w.store.paths(`${EVENT_PATH}/slots/`)).toEqual([slotPath(1)]);
    expect(w.store.at(assignmentOf(3))).toBeUndefined();
    expect(w.store.at(slotPath(1))).toMatchObject({
      creditMinutes: 120,
      startsAt: iso(START + 60_000),
      version: 2,
    });
    await run(w, (tx) =>
      port(w).createSlots(tx, EVENT_PATH, 0, view({ previousCount: 1 }), 'closed'),
    );
    expect(w.store.paths(`${EVENT_PATH}/slots/`)).toEqual([]);
  });
});

describe('SlotPort.createSlots (3/4)', () => {
  it('[R-STF-017] never goes below the slots already taken, and never reopens a taken slot', async () => {
    const w = makeWorld(['w1'], 2);
    await claimSlot(ctxOf('w1'), slotPath(1), w.runtime);
    expect(
      await codeOf(
        run(w, (tx) =>
          port(w).createSlots(tx, EVENT_PATH, 0, view({ previousCount: 2 }), 'closed'),
        ),
      ),
    ).toBe('SLOT_STATE');
    expect(
      await codeOf(
        run(w, (tx) => port(w).createSlots(tx, EVENT_PATH, 2, view({ previousCount: 2 }), 'open')),
      ),
    ).toBe('SLOT_STATE');
    expect(w.store.at(slotPath(1))).toMatchObject({ state: 'assigned' });
  });

  it('refuses to close an open slot (not in the lifecycle table) and a missing existing slot', async () => {
    const w = makeWorld(['w1'], 1);
    expect(
      await codeOf(
        run(w, (tx) =>
          port(w).createSlots(tx, EVENT_PATH, 1, view({ previousCount: 1 }), 'closed'),
        ),
      ),
    ).toBe('SLOT_STATE');
    expect(
      await codeOf(
        run(w, (tx) => port(w).createSlots(tx, EVENT_PATH, 2, view({ previousCount: 2 }), 'open')),
      ),
    ).toBe('RECORD_INVALID');
  });
});

describe('SlotPort.createSlots (4/4)', () => {
  it('validates every input', async () => {
    const w = fresh();
    const call = (n: unknown, v: SlotTemplate, s: unknown = 'closed', p: string = EVENT_PATH) =>
      codeOf(run(w, (tx) => port(w).createSlots(tx, p, n as number, v, s as 'closed')));
    expect(await call(41, view())).toBe('INVALID_INPUT');
    expect(await call(-1, view())).toBe('INVALID_INPUT');
    expect(await call(1, view(), 'assigned')).toBe('INVALID_INPUT');
    expect(await call(1, view({ unitId: 'u2' }))).toBe('INVALID_INPUT');
    expect(await call(1, view({ eventId: 'e2' }))).toBe('INVALID_INPUT');
    expect(await call(1, view({ offeringId: '' }))).toBe('INVALID_INPUT');
    expect(await call(1, view({ startsAt: 'soon' }))).toBe('INVALID_INPUT');
    expect(await call(1, view({ locationIds: 'r1' as never }))).toBe('INVALID_INPUT');
    expect(await call(1, view({ locationIds: [''] }))).toBe('INVALID_INPUT');
    expect(await call(1, view({ creditMinutes: Number.NaN }))).toBe('INVALID_INPUT');
    expect(await call(1, view({ previousCount: 99 }))).toBe('INVALID_INPUT');
    expect(await call(1, view(), 'closed', 'orgs/o1/units/u1/events')).toBe('INVALID_INPUT');
    expect(w.store.paths(`${EVENT_PATH}/slots/`)).toEqual([]);
  });
});
