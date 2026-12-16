import { defaultOf } from './membership';
import type { HoursTx } from './ports';
import type { LedgerDoc, SnapshotItem } from './types';

/**
 * Every active unit's allocation for a week (R-HRS-046): for each of the person's memberships,
 * the stored allocation of the ledger, else that membership's default (a missing default fails
 * closed). A stored allocation of a unit the person no longer belongs to still counts. The
 * memberships are loaded on the server here; nothing depends on what the caller knows.
 */
// @rule R-HRS-046
export async function effectiveAllocations(
  tx: HoursTx,
  orgId: string,
  pid: string,
  ledger: LedgerDoc,
): Promise<Record<string, number>> {
  const out: Record<string, number> = { ...ledger.allocatedByUnit };
  for (const m of await tx.listMemberships(orgId, pid)) {
    if (Object.hasOwn(out, m.unitId)) continue;
    const minutes = defaultOf(m.data, orgId, pid);
    if (isWorker(m.data)) out[m.unitId] = minutes;
  }
  return out;
}

function isWorker(raw: unknown): boolean {
  const m = raw as { active?: unknown; roles?: unknown };
  return m.active === true && Array.isArray(m.roles) && m.roles.includes('worker');
}

export const sumOf = (allocations: Readonly<Record<string, number>>): number =>
  Object.values(allocations).reduce((total, minutes) => total + minutes, 0);

export const snapshotOf = (allocations: Readonly<Record<string, number>>): SnapshotItem[] =>
  Object.entries(allocations).map(([unitId, allocatedMinutes]) => ({ unitId, allocatedMinutes }));

export interface OpenedWeek {
  readonly doc: LedgerDoc;
  /** Present only when this call opened the week (version 0). */
  readonly snapshot: SnapshotItem[] | undefined;
}

/**
 * The first write to a week's ledger snapshots every active unit's allocation into
 * `allocatedByUnit`, so later default changes never alter a past week (R-HRS-047).
 */
// @rule R-HRS-047
export async function openWeek(
  tx: HoursTx,
  orgId: string,
  pid: string,
  ledger: LedgerDoc,
): Promise<OpenedWeek> {
  if (ledger.version !== 0) return { doc: ledger, snapshot: undefined };
  const allocatedByUnit = await effectiveAllocations(tx, orgId, pid, ledger);
  return { doc: { ...ledger, allocatedByUnit }, snapshot: snapshotOf(allocatedByUnit) };
}
