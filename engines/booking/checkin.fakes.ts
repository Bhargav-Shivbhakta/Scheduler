import { adminCancelEvent } from '../calendar';
import { applyEventChange } from './change';
import { claimSlot } from './claim';
import { createBookingPort } from './busy-port';
import { createSlotPort } from './slot-port';
import { ctxOf, domainEventId, EVENT_PATH, makeWorld, slotPath } from './testing.fakes';
import type { World } from './testing.fakes';

/** An admin cancels the event in one transaction (the event goes to `changing`). */
export async function cancelEventAs(w: World) {
  const { event } = await w.runtime.transact((s) =>
    adminCancelEvent(ctxOf('a1', 'unit_admin'), EVENT_PATH, 'schedule_change', 3, {
      tx: s.tx,
      auditTx: s.auditTx,
      now: s.now,
      newId: s.newId,
      slots: createSlotPort(s.now),
      bookings: createBookingPort(s.now),
    }),
  );
  return event;
}

/** Two workers hold s1 and s2; s1 is then checked in; an admin cancels the event; Booking applies. */
export async function cancelWithCheckedIn() {
  const w = makeWorld(['w1', 'w2'], 2);
  await claimSlot(ctxOf('w1'), slotPath(1), w.runtime);
  await claimSlot(ctxOf('w2'), slotPath(2), w.runtime);
  w.store.seed(slotPath(1), { ...w.store.at(slotPath(1)), state: 'checked_in' });
  const event = await cancelEventAs(w);
  const run = () =>
    applyEventChange(EVENT_PATH, event.version, {
      ...w.runtime,
      domainEventId: domainEventId(w.store, 'event.cancelling'),
    });
  return { w, run };
}
