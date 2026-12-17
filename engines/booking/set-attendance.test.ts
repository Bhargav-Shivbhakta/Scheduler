import { describe, expect, it } from 'vitest';
import { claimSlot } from './claim';
import { findWorkerSlot, moveWorkerSlot } from './set-attendance';
import {
  codeOf,
  ctxOf,
  EVENT_PATH,
  makeWorld,
  slotPath,
  bookingOf,
  NOW,
  iso,
} from './testing.fakes';
import type { World } from './testing.fakes';

const clock = () => new Date(NOW);
const must = <T>(v: T | undefined): T => {
  if (v === undefined) throw new Error('expected a value');
  return v;
};

async function claimed(): Promise<World> {
  const w = makeWorld(['w1', 'w2'], 2);
  await claimSlot(ctxOf('w1'), slotPath(1), w.runtime);
  return w;
}

const find = (w: World, pid: string, path = EVENT_PATH) =>
  w.runtime.transact((s) => findWorkerSlot(s.tx, path, pid));

describe('findWorkerSlot', () => {
  it("finds the slot the worker holds, by the worker's own booking record", async () => {
    const w = await claimed();
    const found = await find(w, 'w1');
    expect(found?.slotPath).toBe(slotPath(1));
    expect(found?.state).toBe('assigned');
  });

  it('returns undefined for a worker with no slot in the event', async () => {
    const w = await claimed();
    expect(await find(w, 'w2')).toBeUndefined();
  });

  it('returns undefined when the slot names someone else (records disagree)', async () => {
    const w = await claimed();
    w.store.seed(`${slotPath(1)}/private/assignment`, {
      assigneeId: 'w2',
      hostIds: ['h1'],
      claimedAt: iso(NOW),
    });
    expect(await find(w, 'w1')).toBeUndefined();
  });

  it('refuses a missing event, offering or booking record, and bad ids', async () => {
    const w = await claimed();
    expect(await codeOf(find(w, 'w1', EVENT_PATH.replace('e1', 'e9')))).toBe('INVALID_INPUT');
    w.store.seed(`${EVENT_PATH}`, { ...w.store.at(EVENT_PATH), offeringId: 'nope' });
    expect(await codeOf(find(w, 'w1'))).toBe('RECORD_INVALID');
    const w2 = await claimed();
    w2.store.docs.delete(bookingOf('w1'));
    expect(await codeOf(find(w2, 'w1'))).toBe('BOOKING_RECORD_MISSING');
    expect(await codeOf(find(w2, '../x'))).toBe('INVALID_INPUT');
    expect(await codeOf(find(w2, 'w1', 'orgs/o1'))).toBe('INVALID_INPUT');
  });
});

describe('moveWorkerSlot', () => {
  it('moves an assigned slot to checked_in and no_show, bumping the version and naming no one', async () => {
    const w = await claimed();
    const found = await find(w, 'w1');
    const out = await w.runtime.transact(async (s) => {
      const r = moveWorkerSlot(s.tx, must(found), 'checked_in', s.now);
      return r;
    });
    expect(out).toEqual({ state: 'checked_in', version: must(found).version + 1, changed: true });
    const stored = w.store.at(slotPath(1));
    expect(stored?.['state']).toBe('checked_in');
    expect(stored?.['updatedBy']).toBe('system');
    expect(stored?.['held']).toBe(false);
    const w2 = await claimed();
    const f2 = await find(w2, 'w1');
    await w2.runtime.transact((s) =>
      Promise.resolve(moveWorkerSlot(s.tx, must(f2), 'no_show', s.now)),
    );
    expect(w2.store.at(slotPath(1))?.['state']).toBe('no_show');
  });

  it('is a no-op when the slot is already in the target state', async () => {
    const w = await claimed();
    w.store.seed(slotPath(1), { ...w.store.at(slotPath(1)), state: 'checked_in' });
    const found = await find(w, 'w1');
    const out = await w.runtime.transact((s) =>
      Promise.resolve(moveWorkerSlot(s.tx, must(found), 'checked_in', s.now)),
    );
    expect(out.changed).toBe(false);
    expect(w.store.at(slotPath(1))?.['version']).toBe(must(found).version);
  });
});

describe('moveWorkerSlot (2)', () => {
  it('[R-EXM-041] moves a no_show slot back to checked_in, and refuses every other move with SLOT_STATE', async () => {
    const w = await claimed();
    w.store.seed(slotPath(1), { ...w.store.at(slotPath(1)), state: 'no_show' });
    const found = await find(w, 'w1');
    await w.runtime.transact((s) =>
      Promise.resolve(moveWorkerSlot(s.tx, must(found), 'checked_in', s.now)),
    );
    expect(w.store.at(slotPath(1))?.['state']).toBe('checked_in');
    w.store.seed(slotPath(1), { ...w.store.at(slotPath(1)), state: 'no_show' });
    const again = await find(w, 'w1');
    expect(() =>
      moveWorkerSlot({ set: () => undefined }, must(again), 'assigned', clock),
    ).toThrowError(expect.objectContaining({ code: 'SLOT_STATE' }));
  });
});
