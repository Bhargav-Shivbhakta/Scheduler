import { invalidInput } from './errors';
import { parseBooking } from './docs';
import { bookedOf, noticeOf } from './held';
import { loadBooking, loadEnv } from './load';
import { bookingCollectionOf, parsePersonPath, parseUnitPath } from './paths';
import type { BookingRuntime, TxScope } from './ports';
import { voidRequest } from './overcap/void';
import { releaseAssignment } from './release-assignment';
import { withRetry } from './retry';
import { nowMs } from './validate';

export interface RemovalOutcome {
  readonly released: number;
  readonly skipped: number;
  /** Open requests ended as voided (R-HRS-058). */
  readonly voided: number;
}

const SYSTEM = 'system';

/** Slot paths of the person's assignments in this unit that start in the future (committed data). */
async function futureSlots(scope: TxScope, orgId: string, pid: string, unitId: string) {
  const now = nowMs(scope.now);
  const records = await scope.tx.list<unknown>(bookingCollectionOf(orgId, pid));
  const found = records.flatMap((r) => parseBooking(r.data).assignments);
  return [
    ...new Set(found.filter((a) => a.unitId === unitId && a.startsAt > now).map((a) => a.slotPath)),
  ];
}

/** Request paths of the person's open requests in this unit, from their booking records. */
async function requestsIn(scope: TxScope, orgId: string, pid: string, unitId: string) {
  const records = await scope.tx.list<unknown>(bookingCollectionOf(orgId, pid));
  const found = records.flatMap((r) => parseBooking(r.data).pending);
  return [...new Set(found.filter((r) => r.unitId === unitId).map((r) => r.requestPath))];
}

// @rule R-CLM-034, R-DRP-013
async function releaseOne(scope: TxScope, slotPath: string, pid: string): Promise<boolean> {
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
    reason: 'roster_removal',
    toState: 'open',
    eventType: 'slot.unassigned',
    late: null,
    noticeMinutes,
  } as const;
  await releaseAssignment(scope, request);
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
): Promise<RemovalOutcome> {
  const { orgId, pid } = parsePersonPath(personPath);
  const unit = parseUnitPath(unitPath);
  if (unit.orgId !== orgId)
    throw invalidInput('The person and the unit are in different organizations.');
  const paths = await withRetry(runtime, (scope) => futureSlots(scope, orgId, pid, unit.unitId));
  let released = 0;
  for (const path of paths) {
    if (await withRetry(runtime, (scope) => releaseOne(scope, path, pid))) released += 1;
  }
  const open = await withRetry(runtime, (scope) => requestsIn(scope, orgId, pid, unit.unitId));
  let voided = 0;
  for (const path of open) {
    if (await withRetry(runtime, (scope) => voidRequest(scope, path, 'roster_removed')))
      voided += 1;
  }
  return { released, skipped: paths.length - released, voided };
}
