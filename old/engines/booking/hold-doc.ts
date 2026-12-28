import type { Env } from './load';
import { assignmentPathOf, holdPathOf } from './paths';
import type { TxScope } from './ports';
import type { SlotDoc } from './types';
import { iso } from './validate';

/**
 * Writes the three records of any hold in the same shape, so nothing a host or worker can read
 * tells a survey hold from an over-limit request (T-53): the public slot is `held` with no end
 * time, the private assignment lists the hosts and names nobody, and the server-only hold record
 * has the holder and the end.
 */
export function writeSlotHold(
  scope: TxScope,
  env: Env,
  w: {
    readonly now: number;
    readonly holderId: string;
    readonly until: number;
    readonly requestId: string | null;
  },
): SlotDoc {
  const slot: SlotDoc = {
    ...env.slot,
    held: true,
    version: env.slot.version + 1,
    updatedAt: iso(w.now),
    updatedBy: 'system',
  };
  scope.tx.set(env.slotPath, slot);
  scope.tx.set(assignmentPathOf(env.slotPath), { ...env.assignment, hostIds: env.event.hostIds });
  const hold = { holderId: w.holderId, until: w.until, requestId: w.requestId };
  scope.tx.set(holdPathOf(env.slotPath), hold);
  return slot;
}
