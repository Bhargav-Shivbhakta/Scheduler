import { describe, expect, it } from 'vitest';
import { adminCancelEvent } from '../calendar';
import type { CalendarDeps } from '../calendar';
import { applyEventChange } from './change';
import { claimSlot } from './claim';
import { createBookingPort } from './busy-port';
import { createSlotPort } from './slot-port';
import {
  assignmentOf,
  bookingOf,
  ctxOf,
  domainEventId,
  EVENT_PATH,
  iso,
  ledgerOf,
  makeWorld,
  NOW,
  slotDoc,
  slotPath,
  START,
  trailDocs,
  UNIT_PATH,
} from './testing.fakes';
import type { World } from './testing.fakes';

const admin = ctxOf('a1', 'unit_admin');
const calendar = <T>(w: World, fn: (d: CalendarDeps) => Promise<T>) =>
  w.runtime.transact((s) =>
    fn({
      tx: s.tx,
      auditTx: s.auditTx,
      now: s.now,
      newId: s.newId,
      slots: createSlotPort(s.now),
      bookings: createBookingPort(s.now),
    }),
  );
const apply = (w: World, version: unknown, id: unknown, path: unknown = EVENT_PATH) =>
  applyEventChange(path as string, version as number, {
    ...w.runtime,
    domainEventId: id as string,
  });

async function held(slots = 3) {
  const w = makeWorld(['w1', 'w2'], slots);
  await claimSlot(ctxOf('w1'), slotPath(1), w.runtime);
  await claimSlot(ctxOf('w2'), slotPath(2), w.runtime);
  return w;
}
const cancel = async (w: World) => {
  const { event } = await calendar(w, (d) =>
    adminCancelEvent(admin, EVENT_PATH, 'schedule_change', 3, d),
  );
  return { version: event.version, id: domainEventId(w.store, 'event.cancelling') };
};

describe('applyEventChange: a cancelled event (1/2)', () => {
  it('[R-DRP-013] [R-EXM-018] releases every assignment, reduces the ledgers and cancels every slot, with no drops', async () => {
    const w = await held();
    w.store.seed(slotPath(3), slotDoc({ state: 'closed' }));
    const { version, id } = await cancel(w);
    const r = await apply(w, version, id);
    expect(r).toMatchObject({ outcome: 'completed', released: 2, moved: 0 });
    for (const n of [1, 2, 3])
      expect(w.store.at(slotPath(n))).toMatchObject({ state: 'cancelled', holdUntil: null });
    expect(w.store.at(assignmentOf(1))).toMatchObject({ assigneeId: null });
    expect(w.store.at(bookingOf('w1'))).toMatchObject({ assignments: [] });
    expect(w.store.at(ledgerOf('w2'))).toMatchObject({ workMinutes: 0, entries: [] });
    expect(w.store.at(EVENT_PATH)).toMatchObject({ status: 'cancelled' });
    expect(w.store.paths(`${UNIT_PATH}/drops/`)).toEqual([]);
    const out = trailDocs(w.store).audit.filter((a) => a['action'] === 'slot.unassigned');
    expect(out).toHaveLength(2);
    expect(out[0]).toMatchObject({ reason: 'event_cancelled' });
    expect(out[0]?.['after']).toMatchObject({
      state: 'cancelled',
      noticeMinutes: Math.floor((START - NOW) / 60_000),
    });
  });

  it('[R-EXM-018] a repeat of the cancel consumer changes nothing', async () => {
    const w = await held(2);
    const { version, id } = await cancel(w);
    await apply(w, version, id);
    const before = JSON.stringify([...w.store.docs]);
    expect((await apply(w, version, id)).outcome).toBe('skipped');
    expect(JSON.stringify([...w.store.docs])).toBe(before);
  });
});

describe('applyEventChange: a cancelled event (2/2)', () => {
  it('skips a slot that is already cancelled and cancels an open one with a hold', async () => {
    const w = await held(3);
    w.store.seed(slotPath(3), slotDoc({ state: 'cancelled', version: 5 }));
    w.store.seed(slotPath(2), slotDoc({ holdUntil: iso(NOW + 60_000) }));
    w.store.seed(bookingOf('w2'), { ...w.store.at(bookingOf('w2')), assignments: [] });
    const { version, id } = await cancel(w);
    await apply(w, version, id);
    expect(w.store.at(slotPath(3))).toMatchObject({ state: 'cancelled', version: 6 });
    expect(w.store.at(slotPath(2))).toMatchObject({ state: 'cancelled', holdUntil: null });
  });
});
