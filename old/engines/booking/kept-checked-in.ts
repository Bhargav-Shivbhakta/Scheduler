import type { Env } from './load';
import { loadPerson } from './load';
import type { TxScope } from './ports';
import { assigneeOf, bookedOf } from './held';
import type { SlotOutcome } from './held';
import { writeTrail } from './trail';
import { iso, nowMs } from './validate';

const SYSTEM = 'system';

/**
 * Backstop for R-EXM-037: a slot already checked in is never moved, released or cancelled by an
 * event change. It is marked as checked against this version (so a retry does nothing twice) and
 * `booking.changeKeptCheckedIn` tells the unit admin; the change still completes.
 */
// @rule R-EXM-037
export async function keepCheckedIn(
  scope: TxScope,
  env: Env,
  version: number,
): Promise<SlotOutcome> {
  const pid = assigneeOf(env);
  const p = await loadPerson(scope.tx, env, pid, nowMs(scope.now));
  const booked = bookedOf(p, env.slotPath);
  if (booked.eventVersion >= version) return 'skipped';
  const assignments = p.booking.assignments.map((a) =>
    a.slotPath === env.slotPath ? { ...a, eventVersion: version } : a,
  );
  const at = iso(nowMs(scope.now));
  scope.tx.set(p.bookingPath, {
    ...p.booking,
    assignments,
    version: p.booking.version + 1,
    updatedAt: at,
    updatedBy: SYSTEM,
  });
  const after = { state: env.slot.state, version };
  await writeTrail(scope, env.ref.orgId, {
    actorId: SYSTEM,
    action: 'booking.changeKeptCheckedIn',
    target: env.slotPath,
    subjectId: pid,
    after,
    event: { type: 'booking.changeKeptCheckedIn', payload: { path: env.slotPath, ...after } },
  });
  return 'kept';
}
