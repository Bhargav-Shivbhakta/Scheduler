import type { UnitPolicy } from '../rules';
import { passedThresholds } from './derive';
import { parseEventPath } from './paths';
import type { CalendarDeps, NewSlotState } from './ports';
import { writeTrail, EVENT_CATEGORY, snapshotOf } from './trail';
import type { EventDoc } from './types';

export const SYSTEM_ACTOR = 'system';

/** The event as it is once locked: status, time, version, and alert thresholds already passed. */
export function lockedCopy(e: EventDoc, now: Date, policy: UnitPolicy, bump: boolean): EventDoc {
  const at = now.toISOString();
  return {
    ...e,
    status: 'locked',
    lockedAt: at,
    alertsSent: passedThresholds(Date.parse(e.startsAt), now.getTime(), policy.alertHours),
    version: bump ? e.version + 1 : e.version,
    updatedAt: at,
  };
}

/** Slot IDs of an event with `n` slots: s1..sn. */
export function slotIdsFor(n: number): string[] {
  return Array.from({ length: n }, (_, i) => `s${i + 1}`);
}

/** True when the lock moment has come or the event is locked: the host may no longer edit. */
export function isLocked(e: Pick<EventDoc, 'status' | 'lockedAt' | 'lockAt'>, now: Date): boolean {
  return e.status !== 'scheduled' || e.lockedAt !== null || Date.parse(e.lockAt) <= now.getTime();
}

/** Writes the lock's audit entry and domain event (deterministic event ID, so a repeat fails). */
export async function recordLock(
  deps: CalendarDeps,
  path: string,
  before: EventDoc,
  locked: EventDoc,
  actorId: string,
): Promise<void> {
  const ref = parseEventPath(path);
  await writeTrail(deps, ref.orgId, {
    actorId,
    action: 'event.locked',
    target: path,
    category: EVENT_CATEGORY,
    before: { status: before.status, lockedAt: before.lockedAt },
    after: { status: locked.status, lockedAt: locked.lockedAt, shortNotice: locked.shortNotice },
    event: {
      type: 'event.locked',
      payload: { path, unitId: ref.unitId, version: locked.version },
    },
    eventId: `lk_${ref.eventId}`,
  });
}

/** Full-document trail for a changed event (`before` and `after` snapshots). */
export function changeTrail(
  action: string,
  path: string,
  actorId: string,
  before: EventDoc,
  after: EventDoc,
  reason?: string,
) {
  const ref = parseEventPath(path);
  return {
    actorId,
    action,
    target: path,
    category: EVENT_CATEGORY,
    before: snapshotOf(before),
    after: snapshotOf(after),
    ...(reason === undefined ? {} : { reason }),
    event: { type: action, payload: { path, unitId: ref.unitId, version: after.version } },
  };
}

/** Makes the event's slots exactly `n`, created in `state`, with the event's fields as template. */
export async function syncSlots(
  deps: CalendarDeps,
  path: string,
  w: { event: EventDoc; n: number; previous: number; state: NewSlotState },
): Promise<void> {
  const ref = parseEventPath(path);
  await deps.slots.createSlots(
    deps.tx,
    path,
    w.n,
    {
      unitId: ref.unitId,
      eventId: ref.eventId,
      offeringId: w.event.offeringId,
      startsAt: w.event.startsAt,
      endsAt: w.event.endsAt,
      locationIds: w.event.locationIds,
      creditMinutes: w.event.creditMinutes,
      previousCount: w.previous,
    },
    w.state,
  );
}
