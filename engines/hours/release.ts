import { openWeek } from './effective';
import { findEntry, withAllocation, withoutEntry } from './ledger';
import { ledgerPathOf } from './paths';
import type { HoursTx, WorkDeps } from './ports';
import type { OrgHours } from './settings';
import { writeAllocationTrail, writeSnapshotTrail } from './trail';
import { RESTORE_REASON, type LedgerDoc } from './types';
import { writeLedger } from './store';

export interface Released {
  readonly doc: LedgerDoc;
  readonly restored:
    { readonly unitId: string; readonly from: number | undefined; readonly to: number } | undefined;
}

/**
 * The ledger without the slot. If an over-limit approval lowered the unit's allocation for this
 * slot, the allocation goes back to its prior value, capped at the soft limit, in the same
 * document (R-HRS-049).
 */
// @rule R-HRS-049
export function withoutSlot(doc: LedgerDoc, slotPath: string, soft: number): Released {
  const entry = findEntry(doc, slotPath);
  const rest = withoutEntry(doc, slotPath);
  if (entry?.priorMinutes === undefined) return { doc: rest, restored: undefined };
  const to = Math.min(entry.priorMinutes, soft);
  const from = doc.allocatedByUnit[entry.unitId];
  return {
    doc: withAllocation(rest, entry.unitId, to),
    restored: { unitId: entry.unitId, from, to },
  };
}

/** Audit entry and event for a restored allocation. */
export async function trailRestore(
  deps: WorkDeps,
  orgId: string,
  pid: string,
  weekKey: string,
  slotPath: string,
  r: NonNullable<Released['restored']>,
): Promise<void> {
  await writeAllocationTrail(deps, {
    actorId: deps.actorId,
    action: 'ledger.allocationRestored',
    orgId,
    personId: pid,
    target: ledgerPathOf(orgId, pid, weekKey),
    unitId: r.unitId,
    weekKey,
    allocatedMinutes: r.to,
    previousMinutes: r.from,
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

export type Settings = OrgHours;
