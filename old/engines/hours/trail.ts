import { emit, record } from '../audit';
import type { TrailDeps } from './ports';
import { HOURS_CATEGORY, type SnapshotItem } from './types';

const FIELDS: ReadonlySet<string> = new Set([
  'unitId',
  'weekKey',
  'allocatedMinutes',
  'previousMinutes',
  'personId',
  'reason',
  'reducedByMinutes',
  'slotPath',
  'snapshot',
  'snapshot.unitId',
  'snapshot.allocatedMinutes',
  'workMinutes',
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
  readonly previousMinutes: number;
  readonly reason: string;
  /** The approved slot (lower and restore only). */
  readonly slotPath?: string;
  /** The week's snapshot when this write opened the ledger (R-HRS-047). */
  readonly snapshot?: readonly SnapshotItem[];
}

/**
 * One audit entry and one `ledger.allocationChanged` event for an allocation change, in the
 * caller's transaction. They carry minutes, IDs and the fixed reason only (no free text).
 */
export async function writeAllocationTrail(deps: TrailDeps, t: AllocationTrail): Promise<void> {
  const writeDeps = { newId: deps.newId, now: deps.now, allowField: allowHoursField };
  const extra = {
    ...(t.slotPath === undefined ? {} : { slotPath: t.slotPath }),
    ...(t.snapshot === undefined ? {} : { snapshot: t.snapshot.map((s) => ({ ...s })) }),
  };
  await record(
    deps.auditTx,
    t.orgId,
    {
      actorId: t.actorId,
      action: t.action,
      target: t.target,
      categories: [HOURS_CATEGORY],
      before: { allocatedMinutes: t.previousMinutes },
      after: {
        unitId: t.unitId,
        weekKey: t.weekKey,
        allocatedMinutes: t.allocatedMinutes,
        ...extra,
      },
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
    previousMinutes: t.previousMinutes,
    ...(t.slotPath === undefined ? {} : { slotPath: t.slotPath }),
  };
  await emit(deps.auditTx, t.orgId, { type: 'ledger.allocationChanged', payload }, writeDeps);
}

/** The audit entry of a first write that only snapshots allocations (work, no allocation change). */
export async function writeSnapshotTrail(
  deps: TrailDeps,
  t: {
    readonly actorId: string;
    readonly orgId: string;
    readonly personId: string;
    readonly target: string;
    readonly weekKey: string;
    readonly snapshot: readonly SnapshotItem[];
  },
): Promise<void> {
  await record(
    deps.auditTx,
    t.orgId,
    {
      actorId: t.actorId,
      action: 'ledger.weekOpened',
      target: t.target,
      categories: [HOURS_CATEGORY],
      after: { weekKey: t.weekKey, snapshot: t.snapshot.map((s) => ({ ...s })) },
      subjectIds: [t.personId],
    },
    { newId: deps.newId, now: deps.now, allowField: allowHoursField },
  );
}

export interface NoticeTrail {
  readonly actorId: string;
  /** `ledger.restoreSkipped` or `ledger.overSoftLimit`: also the type of the event. */
  readonly action: 'ledger.restoreSkipped' | 'ledger.overSoftLimit';
  readonly orgId: string;
  readonly personId: string;
  readonly target: string;
  readonly unitId: string;
  readonly weekKey: string;
  readonly slotPath?: string;
  readonly allocatedMinutes?: number;
}

/** An audit entry and an event telling the coordinator about a case that needs a person. */
export async function writeNoticeTrail(deps: TrailDeps, t: NoticeTrail): Promise<void> {
  const writeDeps = { newId: deps.newId, now: deps.now, allowField: allowHoursField };
  const facts = {
    unitId: t.unitId,
    weekKey: t.weekKey,
    ...(t.slotPath === undefined ? {} : { slotPath: t.slotPath }),
    ...(t.allocatedMinutes === undefined ? {} : { allocatedMinutes: t.allocatedMinutes }),
  };
  await record(
    deps.auditTx,
    t.orgId,
    {
      actorId: t.actorId,
      action: t.action,
      target: t.target,
      categories: [HOURS_CATEGORY],
      after: facts,
      subjectIds: [t.personId],
    },
    writeDeps,
  );
  await emit(
    deps.auditTx,
    t.orgId,
    { type: t.action, payload: { personId: t.personId, ...facts } },
    writeDeps,
  );
}
