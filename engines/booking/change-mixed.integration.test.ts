import { describe, expect, it } from 'vitest';
import { adminUpdateEvent } from '../calendar';
import { applyEventChange } from './change';
import { claimSlot } from './claim';
import { createBookingPort } from './busy-port';
import { createSlotPort } from './slot-port';
import {
  bookingOf,
  ctxOf,
  DAY,
  domainEventId,
  EVENT_PATH,
  iso,
  makeWorld,
  seedEvent,
  slotPath,
  START,
} from './testing.fakes';

describe('applyEventChange: a worker with other events, and slots nobody holds', () => {
  it('[R-EXM-018] changes only the moved event in the booking record and skips open slots', async () => {
    const w = makeWorld(['w1'], 3);
    seedEvent(w.store, 'e2', START + 7 * DAY);
    await claimSlot(ctxOf('w1'), slotPath(1), w.runtime);
    await claimSlot(ctxOf('w1'), slotPath(1, 'e2'), w.runtime);
    const patch = { startsAt: iso(START + DAY), endsAt: iso(START + DAY + 3_600_000) };
    const { event } = await w.runtime.transact((s) =>
      adminUpdateEvent(ctxOf('a1', 'unit_admin'), EVENT_PATH, patch, 3, {
        tx: s.tx,
        auditTx: s.auditTx,
        now: s.now,
        newId: s.newId,
        slots: createSlotPort(s.now),
        bookings: createBookingPort(s.now),
      }),
    );
    const r = await applyEventChange(EVENT_PATH, event.version, {
      ...w.runtime,
      domainEventId: domainEventId(w.store, 'event.changed'),
    });
    expect(r).toMatchObject({ outcome: 'completed', moved: 1 });
    const rec = w.store.at<{ assignments: { slotPath: string; startsAt: number }[] }>(
      bookingOf('w1'),
    );
    const byPath = new Map(rec?.assignments.map((a) => [a.slotPath, a.startsAt]));
    expect(byPath.get(slotPath(1))).toBe(START + DAY);
    expect(byPath.get(slotPath(1, 'e2'))).toBe(START + 7 * DAY);
  });
});
