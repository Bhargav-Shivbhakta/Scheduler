import { settleWorkerSlot } from '../booking';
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
import type { CheckinDoc, ConfirmReason, ConfirmationDoc } from './types';
import { loadWindow, phaseOf, windowPathOf } from './window';
import type { WindowDoc } from './window';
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

/** What the confirmation changed, kept for the host's 10-second undo (P-54, R-CHK-036). */
function confirmationOf(
  id: string,
  at: string,
  slotState: string,
  existing: CheckinDoc | undefined,
): ConfirmationDoc {
  const prior =
    existing === undefined
      ? null
      : (Object.fromEntries(
          Object.entries(existing).filter(([k]) => k !== 'confirmation'),
        ) as unknown as CheckinDoc);
  const priorSlotState =
    slotState === 'no_show' || slotState === 'unconfirmed' ? slotState : 'assigned';
  return { id, at, priorSlotState, prior };
}

/** A host's confirmation closes an open request: the record no longer shows a missing check-in. */
function mootOf(existing: CheckinDoc | undefined, host: string, at: string): Partial<CheckinDoc> {
  const open = existing?.contest != null && existing.correction === null;
  if (!open) return {};
  return { correction: { at, outcome: 'moot', reasonCode: 'host_confirmed', decidedBy: host } };
}

interface Confirmed {
  readonly pid: string;
  readonly target: string;
  readonly confirmationId: string;
  readonly at: string;
}

async function trailConfirmed(scope: TxScope, c: Confirm, k: Confirmed): Promise<void> {
  const { pid, target, confirmationId, at } = k;
  await writeTrail(scope, c.ref.orgId, {
    actorId: c.host,
    action: 'attendance.hostConfirmed',
    target,
    subjectId: pid,
    reason: c.reason,
    after: { personId: pid, status: 'present', method: 'host', confirmationId },
    event: {
      type: 'attendance.checkedIn',
      payload: {
        path: target,
        eventPath: c.eventPath,
        personId: pid,
        method: 'host',
        confirmationId,
        confirmedAt: at,
      },
    },
  });
}

async function confirmOne(scope: TxScope, c: Confirm, pid: string): Promise<CheckinResult> {
  const slot = await requireAssigned(scope.tx, c.eventPath, pid);
  const target = checkinPathOf(c.ref, pid);
  const existing = await loadCheckin(scope.tx, c.ref, pid);
  if (existing?.correction != null && existing.correction.outcome !== 'moot')
    throw new AttendanceError('CORRECTION_DECIDED', 'An admin has already decided this record.');
  if (existing?.status === 'substitute_pending')
    throw new AttendanceError('SUBSTITUTION_EXISTS', 'A walk-in is waiting for a decision here.');
  if (existing?.status === 'present' && slot.state === 'checked_in')
    return resultOf(target, existing, true);
  const confirmation = confirmationOf(scope.newId(), iso(c.now), slot.state, existing);
  await settleWorkerSlot(scope, slot, 'checked_in', c.host);
  const at = iso(c.now);
  const over = {
    status: 'present',
    method: 'host',
    at,
    hostConfirmedAt: at,
    confirmedBy: c.host,
    reasonCode: c.reason,
    late: null,
    confirmation,
  } as const;
  const doc = buildCheckin(c.ref, pid, c.event.hostIds, at, existing, {
    ...over,
    ...mootOf(existing, c.host, at),
  });
  scope.tx.set(target, doc);
  await trailConfirmed(scope, c, { pid, target, confirmationId: confirmation.id, at });
  return resultOf(target, doc, false);
}

/**
 * The first "Mark present" inside the window counts as check-in having run (P-66 (1), R-CHK-033):
 * anyone not marked becomes a no-show at the close. One write per call.
 */
// @rule R-CHK-033
function markRun(scope: TxScope, ref: EventRef, w: WindowDoc, now: number): void {
  if (w.firstHostConfirmAt !== null || phaseOf(w, now) !== 'open') return;
  scope.tx.set(windowPathOf(ref), { ...w, firstHostConfirmAt: iso(now), updatedAt: iso(now) });
}

/**
 * "Mark present": the event's own host confirms workers whose phone failed (R-CHK-014), from 15
 * minutes before the start until 24 hours after the end, so a missing check-in can still be put
 * right. Needs a fixed reason code (never an accommodation or health code, legal T11-3). One
 * transaction for all people; a worker with no slot in the event fails the whole call. A worker
 * already present is left as they were. Every confirmation is audited with the host's ID, and
 * the event `attendance.checkedIn` (method `host`, with its `confirmationId`) tells the worker
 * 15 seconds later, unless the same host undid it first (R-CHK-036, R-NOT-048).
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
    const win = await loadWindow(scope.tx, ref, event, now);
    const out: CheckinResult[] = [];
    for (const pid of people)
      out.push(await confirmOne(scope, { eventPath, ref, event, host: ctx.pid, reason, now }, pid));
    markRun(scope, ref, win.doc, now);
    return out;
  });
}
