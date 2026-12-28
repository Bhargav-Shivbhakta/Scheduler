import { keptWaiting } from './overcap/booking-doc';
import { checkDrop } from '../rules';
import type { Ctx } from '../identity';
import { BookingError, viaRules } from './errors';
import { checkCtx, requireUnitRole } from './guard';
import { loadBooking, loadEnv } from './load';
import type { Env } from './load';
import { parseSlotPath, unitPathOf } from './paths';
import type { BookingRuntime, TxScope } from './ports';
import { releaseAssignment } from './release-assignment';
import { releaseKeptSlot as releaseKept } from './overcap/withdraw';
import { withRetry } from './retry';
import type { SlotResult } from './claim';
import { nowMs } from './validate';

const current = (slotPath: string, env: Env): SlotResult => ({
  slotPath,
  state: env.slot.state,
  version: env.slot.version,
  minutes: env.slot.creditMinutes,
  existing: true,
});

async function dropOnce(ctx: Ctx, slotPath: string, scope: TxScope): Promise<SlotResult> {
  const ref = parseSlotPath(slotPath);
  requireUnitRole(ctx, unitPathOf(ref.orgId, ref.unitId), 'worker');
  const env = await loadEnv(scope.tx, slotPath);
  const now = nowMs(scope.now);
  const decision = viaRules(() =>
    checkDrop({
      workerId: ctx.pid,
      assigneeId: env.assignment.assigneeId,
      event: env.event,
      unitPolicy: { lateDropHours: env.unitPolicy.lateDropHours },
      now,
    }),
  );
  if (!decision.ok) {
    const { reason } = decision;
    if (reason === 'NOT_ASSIGNEE') return { ...current(slotPath, env), late: false };
    throw new BookingError(reason, 'This slot cannot be dropped now.');
  }
  const person = await loadBooking(scope.tx, env, ctx.pid, now);
  const waiting = keptWaiting(person.booking, slotPath);
  if (waiting !== undefined)
    return { ...(await releaseKept(scope, ctx, waiting.requestPath, env)), late: false };
  const released = await releaseAssignment(scope, {
    env,
    person,
    now,
    actorId: ctx.pid,
    reason: 'worker_drop',
    toState: 'open',
    eventType: 'slot.released',
    late: decision.late,
    noticeMinutes: null,
  });
  return { ...released, late: decision.late };
}

/**
 * Flow 5: a worker drops their own slot while the event is locked and has not started. The slot
 * reopens and the booking record, ledger and drop record change in one transaction. Dropping a
 * slot you do not hold returns its current state and changes nothing, so a worker can never
 * drop someone else's slot.
 */
// @rule R-DRP-001, R-DRP-002, R-DRP-005, R-DRP-010, R-DRP-011, R-CLM-034
export function releaseSlot(
  ctx: unknown,
  slotPath: string,
  runtime: BookingRuntime,
): Promise<SlotResult> {
  const who = checkCtx(ctx);
  parseSlotPath(slotPath);
  return withRetry(runtime, (scope) => dropOnce(who, slotPath, scope));
}
