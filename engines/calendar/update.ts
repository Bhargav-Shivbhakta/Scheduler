import { requireHostOf, requireRole } from '../identity';
import type { Ctx } from '../identity';
import type { UnitPolicy } from '../rules';
import { checkVersion, requireNotStarted, requireReason, startChange } from './change';
import { passedThresholds, planEvent } from './derive';
import { CalendarError, invalidInput } from './errors';
import { changeTrail, lockedCopy, recordLock, syncSlots } from './lifecycle';
import { loadCheckInWindow, loadEvent, loadOffering, loadUnitPolicy, requireRooms } from './load';
import { parseEventPath, unitPathOf } from './paths';
import { CHANGE_PATCH_KEYS, HOST_PATCH_KEYS, mergedTimes, parsePatch } from './patch';
import type { EventPatch } from './patch';
import type { CalendarDeps } from './ports';
import { writeTrail } from './trail';
import { CORRECTION_MINUTES, MS_PER_MINUTE, type EventDoc, type EventResult } from './types';
import { iso, requireVersion } from './validate';

type Gate = 'edit' | 'correct';

/**
 * What a host may do with this event now. Before the lock they edit freely; once locked they
 * are refused (EVENT_LOCKED), except to correct a short-notice event in its first 15 minutes,
 * which goes through the admin change path.
 */
// @rule R-EXM-014
// @rule R-EXM-012
function hostGate(event: EventDoc, now: Date): Gate {
  const nowMs = now.getTime();
  if (event.status === 'cancelled') throw invalidInput('This event is cancelled.');
  const unlocked = event.status === 'scheduled' && event.lockedAt === null;
  if (unlocked && Date.parse(event.lockAt) > nowMs) return 'edit';
  const since = event.lockedAt === null ? Number.NaN : Date.parse(event.lockedAt);
  const inWindow = nowMs < since + CORRECTION_MINUTES * MS_PER_MINUTE;
  if (event.shortNotice && event.status === 'locked' && inWindow) return 'correct';
  throw new CalendarError('EVENT_LOCKED', 'This event is locked; ask your department admin.');
}

interface Gated {
  readonly event: EventDoc;
  readonly gate: Gate;
  readonly policy: UnitPolicy;
}

/** Host authorization, then lock state (EVENT_LOCKED first), then the version check. */
async function gated(ctx: Ctx, path: string, version: number, deps: CalendarDeps): Promise<Gated> {
  const ref = parseEventPath(path);
  requireRole(ctx, unitPathOf(ref.orgId, ref.unitId), 'host');
  const event = await loadEvent(deps.tx, path);
  const offeringPath = `orgs/${ref.orgId}/units/${ref.unitId}/offerings/${event.offeringId}`;
  const offering = await loadOffering(deps.tx, offeringPath);
  requireHostOf(ctx, { path: offeringPath, hostIds: offering.hostIds });
  requireNotStarted(event, deps.now(), await loadCheckInWindow(deps.tx, ref.orgId, event.unitId));
  const gate = hostGate(event, deps.now());
  checkVersion(event, version);
  const policy = await loadUnitPolicy(deps.tx, ref.orgId, event.unitId);
  return { event, gate, policy };
}

/** The event after a host edit: every calculated field recomputed by the Rules engine. */
// @rule R-STF-013
function editedEvent(
  e: EventDoc,
  p: EventPatch,
  policy: UnitPolicy,
  w: { now: Date; pid: string },
) {
  const times = mergedTimes(e, p);
  const rooms = p.locationIds ?? [...e.locationIds];
  const extra = p.extraSlots ?? e.requestedExtraSlots;
  const plan = planEvent(
    { headcount: e.headcount, roomCount: rooms.length, extra, ...times },
    policy,
    w.now.getTime(),
  );
  const next: EventDoc = {
    ...e,
    kind: p.kind ?? e.kind,
    startsAt: iso(times.startsAt),
    endsAt: iso(times.endsAt),
    locationIds: rooms,
    inPerson: p.inPerson ?? e.inPerson,
    requestedExtraSlots: extra,
    requiredSlots: plan.requiredSlots,
    creditMinutes: plan.creditMinutes,
    shortNotice: plan.shortNotice,
    lockAt: plan.lockAt,
    alertsSent: passedThresholds(times.startsAt, w.now.getTime(), policy.alertHours),
    version: e.version + 1,
    updatedAt: w.now.toISOString(),
    updatedBy: w.pid,
  };
  return { next, locksNow: plan.shortNotice };
}

/**
 * A host moves or edits an event before its lock. Everything calculated is recomputed:
 * required slots, lock time, credit minutes and the short-notice flag; the slot count follows.
 * A move that brings the lock moment into the past locks the event in the same transaction.
 */
// @rule R-EXM-001
// @rule R-EXM-020
// @rule R-EXM-027
export async function updateEvent(
  ctx: Ctx,
  eventPath: string,
  rawPatch: unknown,
  rawVersion: unknown,
  deps: CalendarDeps,
): Promise<EventResult> {
  const { event, gate, policy } = await gated(ctx, eventPath, requireVersion(rawVersion), deps);
  const by = { actorId: ctx.pid, policy };
  if (gate === 'correct') {
    const patch = parsePatch(rawPatch, CHANGE_PATCH_KEYS);
    return startChange(deps, eventPath, event, { patch, reason: null }, by);
  }
  const now = deps.now();
  const patch = parsePatch(rawPatch, HOST_PATCH_KEYS);
  if (patch.locationIds)
    await requireRooms(deps.tx, parseEventPath(eventPath).orgId, patch.locationIds);
  const { next, locksNow } = editedEvent(event, patch, policy, {
    now,
    pid: ctx.pid,
  });
  const stored = locksNow ? lockedCopy(next, now, policy, false) : next;
  deps.tx.set(eventPath, stored);
  const state = locksNow ? 'open' : 'closed';
  const slots = {
    event: stored,
    n: stored.requiredSlots,
    previous: event.requiredSlots,
    state,
  } as const;
  await syncSlots(deps, eventPath, slots);
  const ref = parseEventPath(eventPath);
  await writeTrail(
    deps,
    ref.orgId,
    changeTrail('event.updated', eventPath, ctx.pid, event, stored),
  );
  if (locksNow) await recordLock(deps, eventPath, event, stored, ctx.pid);
  return { path: eventPath, event: stored };
}

/**
 * A host cancels an event before its lock (or within the 15-minute correction window of a
 * short-notice event, through the change path). The reason is one of a fixed set of codes.
 */
// @rule R-EXM-001
// @rule R-EXM-020
export async function cancelEvent(
  ctx: Ctx,
  eventPath: string,
  rawReason: unknown,
  rawVersion: unknown,
  deps: CalendarDeps,
): Promise<EventResult> {
  const reason = requireReason(rawReason);
  const { event, gate, policy } = await gated(ctx, eventPath, requireVersion(rawVersion), deps);
  if (gate === 'correct') {
    const by = { actorId: ctx.pid, policy };
    return startChange(deps, eventPath, event, { patch: null, reason }, by);
  }
  const next: EventDoc = {
    ...event,
    status: 'cancelled',
    cancelReason: reason,
    version: event.version + 1,
    updatedAt: deps.now().toISOString(),
    updatedBy: ctx.pid,
  };
  deps.tx.set(eventPath, next);
  await syncSlots(deps, eventPath, {
    event: next,
    n: 0,
    previous: event.requiredSlots,
    state: 'closed',
  });
  const ref = parseEventPath(eventPath);
  const trail = changeTrail('event.cancelled', eventPath, ctx.pid, event, next, reason);
  await writeTrail(deps, ref.orgId, trail);
  return { path: eventPath, event: next };
}
