import { adminUpdateEvent } from '../calendar';
import { applyEventChange } from './change';
import { claimSlot } from './claim';
import { createBookingPort } from './busy-port';
import { createSlotPort } from './slot-port';
import {
  ctxOf,
  DAY,
  domainEventId,
  EVENT_PATH,
  iso,
  makeWorld,
  seedEvent,
  slotPath,
  START,
  UNIT_PATH,
} from './testing.fakes';

/** A worker holds two events in one week; the unit's weekly cap drops to 1; an admin moves one. */
export async function capsScenario(shiftMs = 3_600_000, hourLimit?: number) {
  const w = makeWorld(['w1'], 2);
  seedEvent(w.store, 'e2', START + DAY);
  await claimSlot(ctxOf('w1'), slotPath(1), w.runtime);
  await claimSlot(ctxOf('w1'), slotPath(1, 'e2'), w.runtime);
  const policy = w.store.at<Record<string, unknown>>(`${UNIT_PATH}/policies/current`);
  w.store.seed(`${UNIT_PATH}/policies/current`, { ...policy, weeklyClaimCap: 1, dailyShiftCap: 1 });
  if (hourLimit !== undefined)
    w.store.seed(`orgs/o1/policy/current`, {
      softWeeklyMinutes: hourLimit,
      hardWorkWeeklyMinutes: hourLimit,
      workweekStartDay: 1,
    });
  const patch = { startsAt: iso(START + shiftMs), endsAt: iso(START + shiftMs + 3_600_000) };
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
  const result = await applyEventChange(EVENT_PATH, event.version, {
    ...w.runtime,
    domainEventId: domainEventId(w.store, 'event.changed'),
  });
  return { w, result };
}
