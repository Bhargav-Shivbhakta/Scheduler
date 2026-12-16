import { emit, record } from '../audit';
import type { TrailDeps } from './ports';
import { HOURS_CATEGORY } from './types';

const FIELDS: ReadonlySet<string> = new Set([
  'unitId',
  'weekKey',
  'allocatedMinutes',
  'previousMinutes',
  'personId',
  'reason',
  'reducedByMinutes',
]);

/** Audit-visible field names of this engine: minutes, IDs and the fixed reason only. */
export const allowHoursField = (path: string): boolean => FIELDS.has(path);

export interface AllocationTrail {
  readonly actorId: string;
  readonly action: string;
  readonly orgId: string;
  readonly personId: string;
  readonly target: string;
  readonly unitId: string;
  readonly weekKey: string;
  readonly allocatedMinutes: number;
  readonly previousMinutes: number | undefined;
  readonly reason: string;
}

/**
 * One audit entry and one `ledger.allocationChanged` event for an allocation change, in the
 * caller's transaction. They carry minutes, IDs and the fixed reason only (no free text).
 */
export async function writeAllocationTrail(deps: TrailDeps, t: AllocationTrail): Promise<void> {
  const writeDeps = { newId: deps.newId, now: deps.now, allowField: allowHoursField };
  const prior = t.previousMinutes === undefined ? {} : { previousMinutes: t.previousMinutes };
  await record(
    deps.auditTx,
    t.orgId,
    {
      actorId: t.actorId,
      action: t.action,
      target: t.target,
      categories: [HOURS_CATEGORY],
      ...(t.previousMinutes === undefined
        ? {}
        : { before: { allocatedMinutes: t.previousMinutes } }),
      after: { unitId: t.unitId, weekKey: t.weekKey, allocatedMinutes: t.allocatedMinutes },
      reason: t.reason,
      subjectIds: [t.personId],
    },
    writeDeps,
  );
  const payload = {
    personId: t.personId,
    unitId: t.unitId,
    weekKey: t.weekKey,
    allocatedMinutes: t.allocatedMinutes,
    reason: t.reason,
    ...prior,
  };
  await emit(deps.auditTx, t.orgId, { type: 'ledger.allocationChanged', payload }, writeDeps);
}
