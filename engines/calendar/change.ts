import type { UnitPolicy } from '../rules';
import { lockTimeFor } from '../rules';
import { creditFor, passedThresholds } from './derive';
import { CalendarError, invalidInput, viaRules } from './errors';
import { changeTrail, slotIdsFor } from './lifecycle';
import { requireRooms } from './load';
import { parseEventPath } from './paths';
import { mergedTimes } from './patch';
import type { EventPatch } from './patch';
import type { CalendarDeps } from './ports';
import { writeTrail } from './trail';
import { MS_PER_MINUTE } from './types';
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

/**
 * No host or admin may change or cancel an event once its check-in window has opened
 * (`startsAt - checkInWindow`, T-36); a started event is always past that point.
 */
// @rule R-EXM-032, R-EXM-037
export function requireNotStarted(event: EventDoc, now: Date, checkInMinutes: number): void {
  if (now.getTime() >= Date.parse(event.startsAt) - checkInMinutes * MS_PER_MINUTE)
    throw new CalendarError(
      'EVENT_STARTED',
      'Check-in has opened for this event and it can no longer be changed.',
    );
}

// @rule R-EXM-030
// @rule R-EXM-033
function patched(e: EventDoc, p: EventPatch, policy: UnitPolicy, now: Date): EventDoc {
  const t = mergedTimes(e, p);
  if (t.startsAt <= now.getTime()) throw invalidInput('An event cannot be moved into the past.');
  const locationIds = p.locationIds ?? e.locationIds;
  if (locationIds.length !== e.locationIds.length)
    throw invalidInput('The number of rooms cannot change after the lock.');
  const lock = viaRules(() => lockTimeFor(t.startsAt, now.getTime(), policy));
  return {
    ...e,
    startsAt: iso(t.startsAt),
    endsAt: iso(t.endsAt),
    locationIds,
    creditMinutes: creditFor(t.startsAt, t.endsAt, policy),
    lockAt: iso(lock.lockAt),
    shortNotice: lock.shortNotice,
    alertsSent: passedThresholds(t.startsAt, now.getTime(), policy.alertHours),
  };
}

/** The slots that are open right now, read before the change touches any of them. */
async function openSlotIds(deps: CalendarDeps, path: string): Promise<string[]> {
  const rows = await deps.tx.list<{ state?: unknown }>(`${path}/slots`);
  return rows.filter((r) => r.data.state === 'open').map((r) => r.id);
}

/** Server-only: what the change notice shows (old and new time and rooms), no person (R-API-007). */
function lastChangeOf(before: EventDoc, after: EventDoc, now: Date) {
  const times = (e: EventDoc) => ({
    startsAt: e.startsAt,
    endsAt: e.endsAt,
    locationIds: e.locationIds,
  });
  return {
    version: after.version,
    changedAt: now.toISOString(),
    before: times(before),
    after: times(after),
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
  const ref = parseEventPath(path);
  if (change.patch?.locationIds) await requireRooms(deps.tx, ref.orgId, change.patch.locationIds);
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
  const openBefore = await openSlotIds(deps, path);
  deps.tx.set(path, { ...next, openBefore });
  deps.tx.set(`${path}/private/lastChange`, lastChangeOf(event, next, now));
  await deps.slots.copyEventToSlots(deps.tx, path, slotIdsFor(next.requiredSlots), {
    startsAt: next.startsAt,
    endsAt: next.endsAt,
    hostIds: next.hostIds,
    locationIds: next.locationIds,
    creditMinutes: next.creditMinutes,
    version: next.version,
  });
  const type = cancel ? 'event.cancelling' : 'event.changed';
  const trail = changeTrail(type, path, by.actorId, event, next, change.reason ?? undefined);
  await writeTrail(deps, ref.orgId, trail);
  return { path, event: next };
}
