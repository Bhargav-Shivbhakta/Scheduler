import { invalidInput } from './errors';
import { lockedCopy, recordLock, slotIdsFor, SYSTEM_ACTOR } from './lifecycle';
import { loadEvent, loadUnitPolicy } from './load';
import { parseEventPath } from './paths';
import type { CalendarDeps, EventQueryPort } from './ports';

export const MAX_LOCK_BATCH = 200;

/**
 * Locks one event if its lock time has come and it has not been locked: sets `lockedAt`, status
 * `locked`, opens its slots and writes its audit entry and event, all in one transaction. A
 * repeat or an overlapping run finds `lockedAt` set and does nothing.
 */
// @rule R-EXM-004
// @rule R-EXM-005
// @rule R-EXM-003
export async function lockDue(eventPath: string, deps: CalendarDeps): Promise<{ locked: boolean }> {
  const ref = parseEventPath(eventPath);
  const event = await loadEvent(deps.tx, eventPath);
  const now = deps.now();
  const due = event.status === 'scheduled' && event.lockedAt === null;
  if (!due || Date.parse(event.lockAt) > now.getTime()) return { locked: false };
  const policy = await loadUnitPolicy(deps.tx, ref.orgId, event.unitId);
  const locked = lockedCopy(event, now, policy, true);
  deps.tx.set(eventPath, locked);
  await deps.slots.openSlots(deps.tx, eventPath, slotIdsFor(event.requiredSlots));
  await recordLock(deps, eventPath, event, locked, SYSTEM_ACTOR);
  return { locked: true };
}

/** The paths the lock job should lock now (the job calls `lockDue` for each, one transaction each). */
export async function listDueForLock(
  port: EventQueryPort,
  now: Date,
  limit = MAX_LOCK_BATCH,
): Promise<string[]> {
  if (Number.isNaN(now.getTime())) throw invalidInput('The time is not valid.');
  if (!Number.isSafeInteger(limit) || limit < 1 || limit > MAX_LOCK_BATCH)
    throw invalidInput('The batch size is not valid.');
  const found = await port.dueForLock(now.toISOString(), limit);
  return found.slice(0, limit).map((e) => {
    parseEventPath(e.path);
    return e.path;
  });
}
