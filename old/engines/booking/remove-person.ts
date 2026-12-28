import { parseBooking } from './docs';
import { invalidInput } from './errors';
import { bookedOf, noticeOf } from './held';
import { loadBooking, loadEnv } from './load';
import { bookingCollectionOf, parsePersonPath, parseUnitPath } from './paths';
import type { BookingRuntime, TxScope } from './ports';
import { voidRequest } from './overcap/void';
import { releaseAssignment } from './release-assignment';
import { freedSlots, markFreed, planRemoval } from './removal-plan';
import { withRetry } from './retry';
import { announceShiftsReleased } from './shifts-released';
import type { ShiftsNotice } from './shifts-released';
import { nowMs } from './validate';
import type { ReleaseReason } from './types';

/** An early end of access: only shifts that start at or after `fromMs` are freed, with the reason `access_ended`. */
export interface ReleaseFrom {
  readonly fromMs: number;
}

export interface RemovalOutcome {
  readonly released: number;
  readonly skipped: number;
  /** Open requests ended as voided (R-HRS-058). */
  readonly voided: number;
}

const SYSTEM = 'system';

/** Request paths of the person's open requests in this unit, from their booking records. */
async function requestsIn(scope: TxScope, orgId: string, pid: string, unitId: string) {
  const records = await scope.tx.list<unknown>(bookingCollectionOf(orgId, pid));
  const found = records.flatMap((r) => parseBooking(r.data).pending);
  return [...new Set(found.filter((r) => r.unitId === unitId).map((r) => r.requestPath))];
}

/** Ends the person's open over-20 requests in the unit as voided; never a drop (R-HRS-058). */
async function voidOpenRequests(
  runtime: BookingRuntime,
  orgId: string,
  pid: string,
  unitId: string,
) {
  const open = await withRetry(runtime, (scope) => requestsIn(scope, orgId, pid, unitId));
  let voided = 0;
  for (const path of open)
    if (await withRetry(runtime, (scope) => voidRequest(scope, path, 'roster_removed')))
      voided += 1;
  return voided;
}

// @rule R-CLM-034, R-DRP-013
async function releaseOne(
  scope: TxScope,
  slotPath: string,
  pid: string,
  mark: ((scope: TxScope) => Promise<void>) | null,
  reason: ReleaseReason,
): Promise<boolean> {
  const env = await loadEnv(scope.tx, slotPath);
  const now = nowMs(scope.now);
  const mine = env.assignment.assigneeId === pid && env.slot.state === 'assigned';
  if (!mine || now >= env.event.startsAt) return false;
  const person = await loadBooking(scope.tx, env, pid, now);
  const noticeMinutes = noticeOf(bookedOf(person, slotPath), now);
  const request = {
    env,
    person,
    now,
    actorId: SYSTEM,
    reason,
    toState: 'open',
    eventType: 'slot.unassigned',
    late: null,
    noticeMinutes,
  } as const;
  await releaseAssignment(scope, request);
  if (mark !== null) await mark(scope);
  return true;
}

/**
 * Flow 9: frees every future slot the person holds in the unit, one transaction per slot, so a
 * failure part-way leaves the rest to a retry and a repeat does nothing twice. The call is made
 * by the system when a roster removal commits (no caller context); it is never a drop. A worker
 * already checked in (within 30 minutes of the start) keeps the slot for the host to resolve.
 */
export async function releaseAllForPerson(
  personPath: string,
  unitPath: string,
  runtime: BookingRuntime,
  notice?: ShiftsNotice,
  from?: ReleaseFrom,
): Promise<RemovalOutcome> {
  const { orgId, pid } = parsePersonPath(personPath);
  const unit = parseUnitPath(unitPath);
  if (unit.orgId !== orgId)
    throw invalidInput('The person and the unit are in different organizations.');
  const key = notice?.eventKey;
  const planned = await planRemoval(runtime, orgId, pid, unit.unitId, key, from?.fromMs);
  const reason = from === undefined ? 'roster_removal' : 'access_ended';
  let released = 0;
  for (const slot of planned.filter((p) => !p.released)) {
    const mark =
      key === undefined ? null : (sc: TxScope) => markFreed(sc, orgId, key, slot.slotPath);
    const one = await withRetry(runtime, (scope) =>
      releaseOne(scope, slot.slotPath, pid, mark, reason),
    );
    if (one) released += 1;
  }
  if (notice !== undefined)
    await announceShiftsReleased(
      runtime,
      orgId,
      pid,
      unit.unitId,
      await freedSlots(runtime, orgId, notice.eventKey),
      notice,
    );
  const skipped = planned.filter((p) => !p.released).length - released;
  // An early end frees only the later shifts; open over-20 requests are decided against the window.
  const voided = from === undefined ? await voidOpenRequests(runtime, orgId, pid, unit.unitId) : 0;
  return { released, skipped, voided };
}
