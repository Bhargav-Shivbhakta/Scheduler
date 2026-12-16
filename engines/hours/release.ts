import { effectiveAllocations, openWeek, sumOf } from './effective';
import { findEntry, withAllocation, withoutEntry, withCarry } from './ledger';
import { ledgerPathOf } from './paths';
import type { HoursTx, WorkDeps } from './ports';
import { writeAllocationTrail, writeNoticeTrail, writeSnapshotTrail } from './trail';
import { RESTORE_REASON, type LedgerDoc } from './types';
import { writeLedger } from './store';

export interface Released {
  readonly doc: LedgerDoc;
  readonly restored?: { readonly unitId: string; readonly from: number; readonly to: number };
  /** The unit whose restore was skipped because a unit admin changed its allocation. */
  readonly skipped?: { readonly unitId: string };
}

/**
 * The ledger without the slot. If an over-limit approval lowered the unit's allocation for this
 * slot, the allocation goes up by that approval's own reduction, never past what it was before
 * the approval, never past the soft limit across all units (other units plus the work that
 * remains), and never below where it is now (R-HRS-049). A unit admin's `setAllocation` for the
 * unit-week at or after the approval means nothing is restored. What the limit keeps from the
 * restore is still owed (T-33): approvals made after this one have their prior value raised by
 * the whole reduction, and the shortfall is added to the latest remaining approval on the unit,
 * so the final allocation never depends on the order in which stacked approvals are released.
 */
// @rule R-HRS-049
export async function releaseSlot(
  tx: HoursTx,
  at: { orgId: string; pid: string },
  doc: LedgerDoc,
  slotPath: string,
  soft: number,
): Promise<Released> {
  const entry = findEntry(doc, slotPath);
  const rest = withoutEntry(doc, slotPath);
  const approval = entry?.approval;
  if (entry === undefined || approval === undefined) return { doc: rest };
  const unit = entry.unitId;
  if ((rest.adminSetAt?.[unit] ?? -1) >= approval.approvedAt)
    return { doc: rest, skipped: { unitId: unit } };
  const all = await effectiveAllocations(tx, at.orgId, at.pid, rest);
  const current = all[unit] as number;
  const room = soft - (sumOf(all) - current + rest.workMinutes);
  const to = Math.max(
    current,
    Math.min(current + approval.reducedByMinutes, approval.priorMinutes, room),
  );
  const later = doc.entries
    .slice(doc.entries.indexOf(entry) + 1)
    .filter((e) => e.unitId === unit && e.approval !== undefined)
    .map((e) => e.slotPath);
  const owedTo = rest.entries.filter((e) => e.unitId === unit && e.approval !== undefined).at(-1);
  const carried = withCarry(rest, {
    later,
    by: approval.reducedByMinutes,
    owedTo: owedTo?.slotPath,
    owed: approval.reducedByMinutes - (to - current),
  });
  if (to === current) return { doc: carried };
  return {
    doc: withAllocation(carried, unit, to),
    restored: { unitId: unit, from: current, to },
  };
}

/** Audit entry and event for a restored allocation, or the notice that a restore was skipped. */
export async function trailReleased(
  deps: WorkDeps,
  at: { orgId: string; pid: string; weekKey: string },
  slotPath: string,
  released: Released,
): Promise<void> {
  const base = { actorId: deps.actorId, orgId: at.orgId, personId: at.pid, weekKey: at.weekKey };
  const target = ledgerPathOf(at.orgId, at.pid, at.weekKey);
  const { restored, skipped } = released;
  if (skipped)
    await writeNoticeTrail(deps, {
      ...base,
      action: 'ledger.restoreSkipped',
      target,
      unitId: skipped.unitId,
      slotPath,
    });
  if (restored)
    await writeAllocationTrail(deps, {
      ...base,
      action: 'ledger.allocationRestored',
      target,
      unitId: restored.unitId,
      allocatedMinutes: restored.to,
      previousMinutes: restored.from,
      reason: RESTORE_REASON,
      slotPath,
    });
}

/** Writes `change(doc)` to the week, opening it with a snapshot when it is new (R-HRS-047). */
export async function writeOpened(
  tx: HoursTx,
  at: { orgId: string; pid: string; weekKey: string },
  ledger: LedgerDoc,
  change: (doc: LedgerDoc) => LedgerDoc,
  deps: WorkDeps,
): Promise<void> {
  const opened = await openWeek(tx, at.orgId, at.pid, ledger);
  writeLedger(tx, at.orgId, at.pid, at.weekKey, change(opened.doc));
  if (opened.snapshot === undefined) return;
  await writeSnapshotTrail(deps, {
    actorId: deps.actorId,
    orgId: at.orgId,
    personId: at.pid,
    target: ledgerPathOf(at.orgId, at.pid, at.weekKey),
    weekKey: at.weekKey,
    snapshot: opened.snapshot,
  });
}
