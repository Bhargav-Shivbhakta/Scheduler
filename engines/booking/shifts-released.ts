import { emit } from '../audit';
import { allowBookingField } from './trail';
import type { BookingRuntime } from './ports';
import { withRetry } from './retry';
import { iso } from './validate';

/**
 * What the caller (the consumer of the removal event) gives so the removed person can be told
 * which shifts went: the domain event's ID (so a repeat writes nothing twice) and the term of the
 * membership that was closed, used when no slot was released.
 */
export interface ShiftsNotice {
  readonly eventKey: string;
  readonly closedTermId: string;
  /** `access_ended` when the worker's access window ran out; the notice then says so. */
  readonly reason?: 'access_ended';
}

interface Released {
  readonly startsAt: number;
  readonly termId: string;
}

/**
 * Once every release of a roster removal is done, writes `person.shiftsReleased`: the person, the
 * unit, the term and the start times of the shifts freed (empty when there were none). Notifications
 * sends the required removal notice from it (Legal I9-2, L10-15). One event per removal event.
 */
// @rule R-NOT-034
// @rule R-NOT-041
export async function announceShiftsReleased(
  runtime: BookingRuntime,
  orgId: string,
  pid: string,
  unitId: string,
  released: readonly Released[],
  notice: ShiftsNotice,
): Promise<void> {
  // The term of the earliest shift freed; with none, the term of the closed membership (T-62).
  const earliest = [...released].sort((a, b) => a.startsAt - b.startsAt)[0];
  const termId = earliest?.termId ?? notice.closedTermId;
  const startsAt = released.map((r) => iso(r.startsAt)).sort();
  const id = `shiftsReleased_${notice.eventKey}`;
  await withRetry(runtime, async (scope) => {
    const path = `orgs/${orgId}/domainEvents/${id}`;
    if ((await scope.auditTx.get(path)) !== undefined) return;
    const deps = { newId: scope.newId, now: scope.now, allowField: allowBookingField };
    const base = { orgPath: `orgs/${orgId}`, personId: pid, unitId, termId, startsAt };
    const payload = notice.reason === undefined ? base : { ...base, reason: notice.reason };
    await emit(scope.auditTx, orgId, { type: 'person.shiftsReleased', payload }, deps, id);
  });
}
