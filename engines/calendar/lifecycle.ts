import type { UnitPolicy } from '../rules';
import { passedThresholds } from './derive';
import { parseEventPath } from './paths';
import type { CalendarDeps } from './ports';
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

/** Opens the event's slots and writes the lock's audit entry and event, all in `deps.tx`. */
// @rule R-EXM-003
export async function openAndRecord(
  deps: CalendarDeps,
  path: string,
  before: EventDoc,
  locked: EventDoc,
  actorId: string,
): Promise<void> {
  const ref = parseEventPath(path);
  await deps.slots.openSlots(deps.tx, path);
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

/** Makes the event's closed slots exactly `n`, with the event's current fields as their template. */
export async function syncSlots(
  deps: CalendarDeps,
  path: string,
  event: EventDoc,
  n: number,
): Promise<void> {
  const ref = parseEventPath(path);
  await deps.slots.createClosedSlots(deps.tx, path, n, {
    unitId: ref.unitId,
    eventId: ref.eventId,
    offeringId: event.offeringId,
    startsAt: event.startsAt,
    endsAt: event.endsAt,
    locationIds: event.locationIds,
    creditMinutes: event.creditMinutes,
  });
}
