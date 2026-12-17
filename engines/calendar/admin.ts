import { requireRole } from '../identity';
import type { Ctx } from '../identity';
import {
  checkVersion,
  requireLockedAndSettled,
  requireNotStarted,
  requireReason,
  startChange,
} from './change';
import { CalendarError, invalidInput } from './errors';
import { loadCheckInWindow, loadEvent, loadUnitPolicy } from './load';
import { parseEventPath, unitPathOf } from './paths';
import { CHANGE_PATCH_KEYS, parsePatch } from './patch';
import type { CalendarDeps, CompleteDeps } from './ports';
import { emit } from '../audit';
import { allowCalendarField, EVENT_CATEGORY, writeTrail } from './trail';
import { MS_PER_MINUTE, STUCK_MINUTES, type EventDoc, type EventResult } from './types';
import { requireVersion } from './validate';

async function loadForAdmin(ctx: Ctx, path: string, deps: CalendarDeps): Promise<EventDoc> {
  const ref = parseEventPath(path);
  requireRole(ctx, unitPathOf(ref.orgId, ref.unitId), 'unit_admin');
  const event = await loadEvent(deps.tx, path);
  requireNotStarted(event, deps.now(), await loadCheckInWindow(deps.tx, ref.orgId, event.unitId));
  requireLockedAndSettled(event);
  return event;
}

/**
 * The unit admin moves a locked event (start, end or rooms). Only the unit admin may do this
 * after the lock. The event goes to `changing` until Booking has rechecked its assignees.
 */
// @rule R-ACC-015
// @rule R-EXM-016
// @rule R-STF-013
export async function adminUpdateEvent(
  ctx: Ctx,
  eventPath: string,
  rawPatch: unknown,
  rawVersion: unknown,
  deps: CalendarDeps,
): Promise<EventResult> {
  const version = requireVersion(rawVersion);
  const event = await loadForAdmin(ctx, eventPath, deps);
  checkVersion(event, version);
  const patch = parsePatch(rawPatch, CHANGE_PATCH_KEYS);
  const policy = await loadUnitPolicy(deps.tx, parseEventPath(eventPath).orgId, event.unitId);
  return startChange(deps, eventPath, event, { patch, reason: null }, { actorId: ctx.pid, policy });
}

/** The unit admin cancels a locked event; Booking releases every assignment, then completes it. */
// @rule R-ACC-015
// @rule R-EXM-016
export async function adminCancelEvent(
  ctx: Ctx,
  eventPath: string,
  rawReason: unknown,
  rawVersion: unknown,
  deps: CalendarDeps,
): Promise<EventResult> {
  const version = requireVersion(rawVersion);
  const reason = requireReason(rawReason);
  const event = await loadForAdmin(ctx, eventPath, deps);
  checkVersion(event, version);
  const policy = await loadUnitPolicy(deps.tx, parseEventPath(eventPath).orgId, event.unitId);
  return startChange(deps, eventPath, event, { patch: null, reason }, { actorId: ctx.pid, policy });
}

/**
 * Called by Booking when it has rechecked every assignee: `changing` becomes `locked` (or
 * `cancelled` for a cancellation). `version` is the version the change produced; a newer
 * change makes the call fail with VERSION_CONFLICT, so a late retry cannot undo it.
 */
export async function completeChange(
  eventPath: string,
  version: number,
  deps: CompleteDeps,
): Promise<EventResult> {
  const ref = parseEventPath(eventPath);
  const event = await loadEvent(deps.tx, eventPath);
  if (event.version !== requireVersion(version))
    throw new CalendarError('VERSION_CONFLICT', 'This event changed again. Reload it.');
  if (event.status !== 'changing') throw invalidInput('This event is not being changed.');
  const now = deps.now().toISOString();
  const { openBefore, ...kept } = event;
  const next: EventDoc = {
    ...kept,
    status: event.cancelling ? 'cancelled' : 'locked',
    changingSince: null,
    cancelling: false,
    version: event.version + 1,
    updatedAt: now,
    updatedBy: 'system',
  };
  deps.tx.set(eventPath, next);
  const type = event.cancelling ? 'event.cancelled' : 'event.updated';
  await writeTrail(deps, ref.orgId, {
    actorId: 'system',
    action: `${type}.completed`,
    target: eventPath,
    category: EVENT_CATEGORY,
    before: { status: event.status, version: event.version },
    after: { status: next.status, version: next.version },
    event: { type, payload: { path: eventPath, unitId: ref.unitId, version: next.version } },
  });
  if (!event.cancelling) await announceOpenSlots(deps, eventPath, next, openBefore);
  return { path: eventPath, event: next };
}

/**
 * Every slot a completed change created or freed (compared with the slots open before it began)
 * gets a `slot.reopened` event, so Notifications can re-offer it (P-44). The ID is fixed per
 * slot and version, so a retry writes nothing twice.
 */
// @rule R-NOT-036
async function announceOpenSlots(
  deps: CompleteDeps,
  eventPath: string,
  next: EventDoc,
  openBefore: readonly string[] | undefined,
) {
  const ref = parseEventPath(eventPath);
  const writeDeps = { newId: deps.newId, now: deps.now, allowField: allowCalendarField };
  for (const row of await deps.tx.list<{ state?: unknown }>(`${eventPath}/slots`)) {
    // Only a slot this change created or freed; one already open before it was announced then.
    if (row.data.state !== 'open' || openBefore?.includes(row.id) === true) continue;
    const payload = {
      path: `${eventPath}/slots/${row.id}`,
      unitId: ref.unitId,
      version: next.version,
    };
    const id = `reopened_${ref.eventId}_${row.id}_v${next.version}`;
    await emit(deps.auditTx, ref.orgId, { type: 'slot.reopened', payload }, writeDeps, id);
  }
}

export interface ChangingEvent {
  readonly path: string;
  readonly status: string;
  readonly changingSince: string | null;
}

/**
 * Events that have been `changing` for more than 10 minutes, or for more than `minutes` when a
 * sweeper retries sooner. Pure: the caller loads the events and queues any alert.
 */
// @rule R-EXM-017
export function findStuckChanges(
  events: readonly ChangingEvent[],
  now: Date,
  minutes: number = STUCK_MINUTES,
): ChangingEvent[] {
  const nowMs = now.getTime();
  if (Number.isNaN(nowMs)) throw invalidInput('The time is not valid.');
  if (!Number.isSafeInteger(minutes) || minutes < 1) throw invalidInput('The wait is not valid.');
  return events.filter((e) => {
    if (e.status !== 'changing') return false;
    const since = Date.parse(e.changingSince ?? '');
    if (Number.isNaN(since)) throw invalidInput('A changing event has no start time.');
    return nowMs - since > minutes * MS_PER_MINUTE;
  });
}
