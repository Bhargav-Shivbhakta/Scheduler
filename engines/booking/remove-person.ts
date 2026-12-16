import { invalidInput } from './errors';
import { parseBooking } from './docs';
import { loadBooking, loadEnv } from './load';
import { bookingCollectionOf, parsePersonPath, parseUnitPath } from './paths';
import type { BookingRuntime, TxScope } from './ports';
import { releaseAssignment } from './release';
import { withRetry } from './retry';
import { nowMs } from './validate';

export interface RemovalOutcome {
  readonly released: number;
  readonly skipped: number;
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

async function releaseOne(scope: TxScope, slotPath: string, pid: string): Promise<boolean> {
  const env = await loadEnv(scope.tx, slotPath);
  const now = nowMs(scope.now);
  const mine = env.assignment.assigneeId === pid && env.slot.state === 'assigned';
  if (!mine || now >= env.event.startsAt) return false;
  const person = await loadBooking(scope.tx, env, pid);
  const booked = person.booking.assignments.find((a) => a.slotPath === slotPath);
  const noticeMinutes = Math.max(0, Math.floor(((booked?.startsAt ?? now) - now) / 60_000));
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
  return { released, skipped: paths.length - released };
}
