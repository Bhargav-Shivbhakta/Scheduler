import { describe, expect, it } from 'vitest';
import { closeOutAttendance } from './close-out';
import {
  CLOSES,
  END,
  EVENT_PATH,
  emptyBooking,
  makeWorld,
  markRan,
  checkinOf,
  slotPath,
} from './testing.fakes';
import type { World } from './testing.fakes';
import { storeSource } from './testing.sweep.fakes';

const AFTER = CLOSES;
const ONE = { pageSize: 1, maxPages: 1 };
const run = (w: World, log: (m: string) => void = () => undefined) =>
  closeOutAttendance(storeSource(w), w.runtime, new Date(w.clock), log, ONE);

/** w1: settled record but slot still assigned. w2: booking record does not match the slot. */
function stuckWorld(): World {
  const w = makeWorld(['w1', 'w2', 'w3']);
  markRan(w);
  w.clock = AFTER;
  w.store.seed(checkinOf('w1'), {
    eventId: 'e1',
    personId: 'w1',
    unitId: 'u1',
    hostIds: ['h1'],
    status: 'present',
    method: 'code',
    at: new Date(END).toISOString(),
    firstCodeShownAt: null,
    confirmedBy: null,
    hostConfirmedAt: null,
    reasonCode: null,
    contest: null,
    correction: null,
    updatedAt: new Date(END).toISOString(),
    updatedBy: 'system',
  });
  w.store.seed('orgs/o1/people/w2/booking/t1', emptyBooking([]));
  return w;
}

describe('rows the sweep can never finish (T-50)', () => {
  it('[R-CHK-033] a settled record on a slot still assigned, and a record that does not match the slot, are counted, flagged and then left out', async () => {
    const w = stuckWorld();
    const logged: string[] = [];
    for (let i = 0; i < 3; i += 1)
      expect(await run(w, (m) => void logged.push(m))).toMatchObject({ failed: 1 });
    expect(w.store.at(slotPath(1))).toMatchObject({ closeOutBlocked: true, closeOutAttempts: 3 });
    for (let i = 0; i < 3; i += 1) await run(w);
    expect(w.store.at(slotPath(2))).toMatchObject({ closeOutBlocked: true, closeOutAttempts: 3 });
    expect(logged).toContain('close-out: worker stuck');
    expect(logged).toContain('close-out: row blocked');
  });

  it('[R-CHK-033] a new due slot is processed after the stuck rows are flagged', async () => {
    const w = stuckWorld();
    for (let i = 0; i < 6; i += 1) expect(await run(w)).toMatchObject({ recorded: 0 });
    expect(w.store.at(slotPath(3))?.['state']).toBe('assigned');
    const last = await run(w);
    expect(last).toMatchObject({ recorded: 1, failed: 0, blocked: 2 });
    expect(w.store.at(slotPath(3))?.['state']).toBe('no_show');
  });

  it('[R-CHK-033] an event that is not yet due is skipped and never counted', async () => {
    const w = stuckWorld();
    w.clock = AFTER - 1;
    // A source that still hands over the row (its query is only a hint): the engine skips it.
    const hint = {
      dueWorkers: () =>
        Promise.resolve({
          rows: [{ eventPath: EVENT_PATH, personId: 'w1', slotPath: slotPath(1) }],
        }),
      blockedCount: () => Promise.resolve(0),
    };
    for (let i = 0; i < 5; i += 1)
      expect(
        await closeOutAttendance(hint, w.runtime, new Date(w.clock), () => undefined, ONE),
      ).toMatchObject({ checked: 1, recorded: 0, failed: 0, blocked: 0 });
    expect(w.store.at(slotPath(1))?.['closeOutAttempts']).toBeUndefined();
    expect(w.store.at(slotPath(1))?.['closeOutBlocked']).toBe(false);
  });
});
