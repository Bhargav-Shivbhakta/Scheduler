import type { Ctx } from '../identity';
import { decide, parseApproval } from './approval';
import type { ApprovalInput, ApprovalRefusal } from './approval';
import { effectiveAllocations, openWeek, sumOf } from './effective';
import { findEntry } from './ledger';
import { allocationIn, requireWorkerMember } from './membership';
import type { HoursTx, TrailDeps } from './ports';
import { loadOrgHours, weekKeyOf } from './settings';
import { readLedger } from './store';

export type ApprovalPreview =
  | {
      readonly ok: true;
      readonly weekKey: string;
      /** This unit's grading allocation now, and what it would be after an approval. */
      readonly allocatedMinutes: number;
      readonly newAllocatedMinutes: number;
      /** Allocated (all units), the work already there (this slot excluded) and the soft limit. */
      readonly allocatedTotalMinutes: number;
      readonly workMinutes: number;
      readonly softLimitMinutes: number;
    }
  | { readonly ok: false; readonly reason: ApprovalRefusal };

/**
 * What `lowerAllocationForApproval` would do, without writing anything: whether an approval
 * could ever succeed for this slot and the unit allocation it would leave. Booking asks before it
 * holds a slot for a request that could never be approved (R-HRS-057). The caller must be the worker or a unit admin of the unit.
 */
// @rule R-HRS-050
export async function previewApproval(
  tx: HoursTx,
  ctx: Ctx,
  personPath: string,
  unitPath: string,
  input: ApprovalInput,
  deps: Pick<TrailDeps, 'now'>,
): Promise<ApprovalPreview> {
  const p = parseApproval(ctx, personPath, unitPath, input, true);
  await requireWorkerMember(tx, p.orgId, p.unitId, p.pid);
  const settings = await loadOrgHours(tx, p.orgId);
  const weekKey = weekKeyOf(settings, p.startsAt);
  const ledger = await readLedger(tx, p.orgId, p.pid, weekKey);
  const opened = await openWeek(tx, p.orgId, p.pid, ledger);
  const all = await effectiveAllocations(tx, p.orgId, p.pid, opened.doc);
  const current = await allocationIn(tx, p.orgId, p.pid, p.unitId, opened.doc);
  // A slot already in the ledger (an admin move) is previewed as if it were not.
  const own = findEntry(ledger, p.slotPath)?.minutes ?? 0;
  const rest = { ...ledger, workMinutes: ledger.workMinutes - own };
  const base = {
    weekKey,
    allocatedMinutes: current,
    allocatedTotalMinutes: sumOf(all),
    workMinutes: rest.workMinutes,
    softLimitMinutes: settings.policy.softWeeklyMinutes,
  };
  const d = decide(p, settings, rest, sumOf(all), deps.now());
  if (!d.ok) return d;
  if (d.reducedByMinutes > current) return { ok: false, reason: 'ALLOCATION_TOO_LOW' };
  return { ok: true, ...base, newAllocatedMinutes: current - d.reducedByMinutes };
}
