import { moveWorkerSlot } from '../booking';
import type { BookingRuntime, TxScope } from '../booking';
import { buildCheckin } from './docs';
import { closeOutDue, loadEvent } from './load';
import { checkinPathOf, parseEventPath } from './paths';
import { withRetry } from './retry';
import { findSlot, loadCheckin } from './slot';
import { writeTrail } from './trail';
import { CONFIRM_WINDOW_MS, CONTEST_WINDOW_MS } from './types';
import { iso, nowMs, requireId } from './validate';

/**
 * `stuck` is a row the sweep will see again and can never finish (the booking record does not
 * match the slot, or the record is settled while the slot is still `assigned`); the job counts it
 * toward the blocked flag (T-50). `skipped` is a plain no-op that leaves the sweep for good or
 * for now (not yet due, or the slot already moved on).
 */
export type CloseOutResult = 'recorded' | 'skipped' | 'stuck';

async function recordOnce(scope: TxScope, eventPath: string, pid: string): Promise<CloseOutResult> {
  const ref = parseEventPath(eventPath);
  const now = nowMs(scope.now);
  const event = await loadEvent(scope.tx, ref, eventPath);
  if (!closeOutDue(event, now)) return 'skipped';
  const slot = await findSlot(scope.tx, eventPath, pid);
  const existing = await loadCheckin(scope.tx, ref, pid);
  const settled = existing?.status === 'present' || existing?.status === 'no_check_in';
  if (slot === undefined || (slot.state === 'assigned' && settled)) return 'stuck';
  if (slot.state !== 'assigned') return 'skipped';
  moveWorkerSlot(scope.tx, slot, 'no_show', scope.now);
  const at = iso(now);
  const target = checkinPathOf(ref, pid);
  const over = { status: 'no_check_in', at } as const;
  scope.tx.set(target, buildCheckin(ref, pid, event.hostIds, at, existing, over));
  await writeTrail(scope, ref.orgId, {
    actorId: 'system',
    action: 'attendance.noShow',
    target,
    subjectId: pid,
    after: { personId: pid, status: 'no_check_in' },
    event: {
      type: 'attendance.noShow',
      payload: {
        path: target,
        eventPath,
        personId: pid,
        confirmUntil: iso(event.endsAt + CONFIRM_WINDOW_MS),
        contestUntil: iso(now + CONTEST_WINDOW_MS),
      },
    },
  });
  return 'recorded';
}

/**
 * Records "No check-in recorded" for one worker of an ended event, 15 minutes after the end, in
 * one transaction: the slot moves to `no_show` through Booking, the record is written, an audit
 * entry is added and `attendance.noShow` is emitted (the worker's notice, legal T11-1). It does
 * nothing when the worker is already present or already recorded, so a rerun or a retry changes
 * nothing twice (R-CHK-015). It never touches eligibility, claim order, holds, removal or hiring.
 */
// @rule R-CHK-015
// @rule R-CHK-019
export async function recordNoCheckIn(
  runtime: BookingRuntime,
  eventPath: string,
  personId: string,
): Promise<CloseOutResult> {
  parseEventPath(eventPath);
  const pid = requireId(personId, 'person');
  return withRetry(runtime, (scope) => recordOnce(scope, eventPath, pid));
}
