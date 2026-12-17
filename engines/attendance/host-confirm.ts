import { moveWorkerSlot } from '../booking';
import type { TxScope } from '../booking';
import { requireHostOf } from '../identity';
import { resultOf } from './check-in';
import type { CheckinResult } from './check-in';
import { buildCheckin } from './docs';
import { AttendanceError, invalidInput } from './errors';
import { checkCtx, notAuthorized } from './guard';
import { confirmWindowOpen, loadEvent } from './load';
import type { EventInfo } from './load';
import { checkinPathOf, parseEventPath } from './paths';
import type { EventRef } from './paths';
import type { AttendanceDeps } from './ports';
import { withRetry } from './retry';
import { loadCheckin, requireAssigned } from './slot';
import { writeTrail } from './trail';
import { CONFIRM_REASONS, MAX_PEOPLE_PER_CALL } from './types';
import type { CheckinDoc, ConfirmReason } from './types';
import { iso, nowMs, requireId, requireOneOf } from './validate';

function cleanPeople(raw: unknown): string[] {
  const list = Array.isArray(raw) ? Array.from(raw as unknown[]) : [];
  if (list.length < 1 || list.length > MAX_PEOPLE_PER_CALL)
    throw invalidInput(`Give 1 to ${MAX_PEOPLE_PER_CALL} people.`);
  return [...new Set(list.map((p) => requireId(p, 'person')))];
}

interface Confirm {
  readonly eventPath: string;
  readonly ref: EventRef;
  readonly event: EventInfo;
  readonly host: string;
  readonly reason: ConfirmReason;
  readonly now: number;
}

/** A host's confirmation closes an open request: the record no longer shows a missing check-in. */
function mootOf(existing: CheckinDoc | undefined, host: string, at: string): Partial<CheckinDoc> {
  const open = existing?.contest != null && existing.correction === null;
  if (!open) return {};
  return { correction: { at, outcome: 'moot', reasonCode: 'host_confirmed', decidedBy: host } };
}

async function confirmOne(scope: TxScope, c: Confirm, pid: string): Promise<CheckinResult> {
  const slot = await requireAssigned(scope.tx, c.eventPath, pid);
  const target = checkinPathOf(c.ref, pid);
  const existing = await loadCheckin(scope.tx, c.ref, pid);
  if (existing?.correction != null && existing.correction.outcome !== 'moot')
    throw new AttendanceError('CORRECTION_DECIDED', 'An admin has already decided this record.');
  if (existing?.status === 'present' && slot.state === 'checked_in')
    return resultOf(target, existing, true);
  moveWorkerSlot(scope.tx, slot, 'checked_in', scope.now);
  const at = iso(c.now);
  const over = {
    status: 'present',
    method: 'host',
    at,
    hostConfirmedAt: at,
    confirmedBy: c.host,
    reasonCode: c.reason,
  } as const;
  const doc = buildCheckin(c.ref, pid, c.event.hostIds, at, existing, {
    ...over,
    ...mootOf(existing, c.host, at),
  });
  scope.tx.set(target, doc);
  await writeTrail(scope, c.ref.orgId, {
    actorId: c.host,
    action: 'attendance.hostConfirmed',
    target,
    subjectId: pid,
    reason: c.reason,
    after: { personId: pid, status: 'present', method: 'host' },
    event: {
      type: 'attendance.checkedIn',
      payload: { path: target, eventPath: c.eventPath, personId: pid, method: 'host' },
    },
  });
  return resultOf(target, doc, false);
}

/**
 * "Mark present": the event's own host confirms workers whose phone failed (R-CHK-014), from 30
 * minutes before the start until 24 hours after the end, so a missing check-in can still be put
 * right. Needs a fixed reason code (never an accommodation or health code, legal T11-3). One
 * transaction for all people; a worker with no slot in the event fails the whole call. A worker
 * already present is left as they were. Every confirmation is audited with the host's ID, and
 * the event `attendance.checkedIn` (method `host`) tells the worker.
 */
// @rule R-CHK-014
export async function hostConfirm(
  rawCtx: unknown,
  eventPath: string,
  personIds: unknown,
  reasonCode: unknown,
  deps: AttendanceDeps,
): Promise<readonly CheckinResult[]> {
  const ctx = checkCtx(rawCtx);
  const ref = parseEventPath(eventPath);
  const people = cleanPeople(personIds);
  const reason = requireOneOf(CONFIRM_REASONS, reasonCode, 'reason');
  return withRetry(deps.runtime, async (scope) => {
    const now = nowMs(scope.now);
    const event = await loadEvent(scope.tx, ref, eventPath);
    requireHostOf(ctx, { path: eventPath, hostIds: event.hostIds });
    if (people.includes(ctx.pid)) throw notAuthorized('You cannot confirm your own attendance.');
    if (!confirmWindowOpen(event, now))
      throw new AttendanceError('WINDOW_CLOSED', 'Attendance can no longer be marked here.');
    const out: CheckinResult[] = [];
    for (const pid of people)
      out.push(await confirmOne(scope, { eventPath, ref, event, host: ctx.pid, reason, now }, pid));
    return out;
  });
}
