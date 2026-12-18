import { keptWaiting } from './overcap/booking-doc';
import { requireTransition } from './lifecycle';
import { loadBooking } from './load';
import type { Env } from './load';
import type { TxScope } from './ports';
import { voidRequest } from './overcap/void';
import { releaseAssignment } from './release-assignment';
import { noteReleasedByChange } from './released-by-change';
import { assigneeOf, bookedOf, isTaken, noticeOf } from './held';
import type { SlotOutcome } from './held';
import type { SlotDoc } from './types';
import { iso, nowMs } from './validate';

const SYSTEM = 'system';

/** Cancel: every held slot is released and every slot ends `cancelled`; it is never a drop. */
// @rule R-EXM-018, R-DRP-013
export async function cancelSlot(scope: TxScope, env: Env): Promise<SlotOutcome> {
  if (env.slot.state === 'cancelled') return 'skipped';
  const now = nowMs(scope.now);
  if (isTaken(env)) {
    const p = await loadBooking(scope.tx, env, assigneeOf(env), now);
    const waiting = keptWaiting(p.booking, env.slotPath);
    if (waiting !== undefined)
      return (await voidRequest(scope, waiting.requestPath, 'event_cancelled'))
        ? 'released'
        : 'skipped';
    const noticeMinutes = noticeOf(bookedOf(p, env.slotPath), now);
    await releaseAssignment(scope, {
      env,
      person: p,
      now,
      actorId: SYSTEM,
      reason: 'event_cancelled',
      toState: 'cancelled',
      eventType: 'slot.unassigned',
      late: null,
      noticeMinutes,
    });
    noteReleasedByChange(scope, env, p.pid, 'event_cancelled', now);
    return 'released';
  }
  requireTransition(env.slot.state, 'cancelled');
  const slot: SlotDoc = {
    ...env.slot,
    state: 'cancelled',
    held: false,
    version: env.slot.version + 1,
    updatedAt: iso(now),
    updatedBy: SYSTEM,
  };
  scope.tx.set(env.slotPath, slot);
  return 'skipped';
}
