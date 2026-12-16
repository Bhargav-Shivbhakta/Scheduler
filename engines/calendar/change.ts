import type { UnitPolicy } from '../rules';
import { creditFor } from './derive';
import { CalendarError, invalidInput } from './errors';
import { changeTrail } from './lifecycle';
import { parseEventPath } from './paths';
import { mergedTimes } from './patch';
import type { EventPatch } from './patch';
import type { CalendarDeps } from './ports';
import { writeTrail } from './trail';
import type { EventDoc, EventResult } from './types';
import { iso } from './validate';

/** Why a cancellation is requested; fixed codes, never free text (T-25). */
export const CANCEL_REASONS = [
  'schedule_change',
  'course_cancelled',
  'room_unavailable',
  'host_unavailable',
  'posted_in_error',
  'other',
] as const;

// @rule R-EXM-028
export function requireReason(v: unknown): string {
  if (typeof v !== 'string' || !(CANCEL_REASONS as readonly string[]).includes(v))
    throw invalidInput('The reason is not one of the accepted reasons.');
  return v;
}

/** The version check every edit makes against the stored event (R-EXM-020). */
// @rule R-EXM-020
export function checkVersion(event: EventDoc, version: number): void {
  if (event.version !== version)
    throw new CalendarError('VERSION_CONFLICT', 'Someone else changed this event. Reload it.');
}

/** Refuses an event that is already being changed or is finished. */
// @rule R-EXM-031
export function requireLockedAndSettled(event: EventDoc): void {
  if (event.status === 'changing')
    throw new CalendarError('EVENT_CHANGING', 'This event is being changed. Try again shortly.');
  if (event.status === 'cancelled' || event.status === 'completed')
    throw invalidInput('This event is no longer active.');
  if (event.status !== 'locked')
    throw new CalendarError('EVENT_NOT_LOCKED', 'This event is not locked yet.');
}

// @rule R-EXM-030
function patched(e: EventDoc, p: EventPatch, policy: UnitPolicy, now: Date): EventDoc {
  const t = mergedTimes(e, p);
  if (t.startsAt <= now.getTime()) throw invalidInput('An event cannot be moved into the past.');
  const locationIds = p.locationIds ?? e.locationIds;
  if (locationIds.length !== e.locationIds.length)
    throw invalidInput('The number of rooms cannot change after the lock.');
  return {
    ...e,
    startsAt: iso(t.startsAt),
    endsAt: iso(t.endsAt),
    locationIds,
    creditMinutes: creditFor(t.startsAt, t.endsAt, policy),
  };
}

/**
 * Flow 8, step 1: one transaction updates the event and its slot copies, sets the status to
 * `changing`, bumps the version and writes the audit entry and `event.changed` (or
 * `event.cancelling`). The Booking consumer rechecks assignees, then calls `completeChange`.
 */
// @rule R-EXM-016
export async function startChange(
  deps: CalendarDeps,
  path: string,
  event: EventDoc,
  change: { patch: EventPatch | null; reason: string | null },
  by: { actorId: string; policy: UnitPolicy },
): Promise<EventResult> {
  const now = deps.now();
  const cancel = change.reason !== null;
  const moved = change.patch === null ? event : patched(event, change.patch, by.policy, now);
  const next: EventDoc = {
    ...moved,
    status: 'changing',
    changingSince: now.toISOString(),
    cancelling: cancel,
    cancelReason: change.reason,
    version: event.version + 1,
    updatedAt: now.toISOString(),
    updatedBy: by.actorId,
  };
  deps.tx.set(path, next);
  await deps.slots.copyEventToSlots(deps.tx, path, {
    startsAt: next.startsAt,
    endsAt: next.endsAt,
    hostIds: next.hostIds,
    locationIds: next.locationIds,
    creditMinutes: next.creditMinutes,
    version: next.version,
  });
  const type = cancel ? 'event.cancelling' : 'event.changed';
  const trail = changeTrail(type, path, by.actorId, event, next, change.reason ?? undefined);
  await writeTrail(deps, parseEventPath(path).orgId, trail);
  return { path, event: next };
}
