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

/** Everything one preview reads: the same facts feed the answer and the coordinator's numbers. */
async function facts(
  tx: HoursTx,
  ctx: Ctx,
  personPath: string,
  unitPath: string,
  input: ApprovalInput,
  deps: Pick<TrailDeps, 'now'>,
) {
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
  const d = decide(p, settings, rest, sumOf(all), deps.now());
  const entries = ledger.entries.filter((e) => e.slotPath !== p.slotPath);
  return { p, settings, weekKey, current, all, rest, d, entries };
}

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
  const f = await facts(tx, ctx, personPath, unitPath, input, deps);
  return toPreview(f);
}

type Facts = Awaited<ReturnType<typeof facts>>;

function toPreview(f: Facts): ApprovalPreview {
  if (!f.d.ok) return f.d;
  if (f.d.reducedByMinutes > f.current) return { ok: false, reason: 'ALLOCATION_TOO_LOW' };
  return {
    ok: true,
    weekKey: f.weekKey,
    allocatedMinutes: f.current,
    newAllocatedMinutes: f.current - f.d.reducedByMinutes,
    allocatedTotalMinutes: sumOf(f.all),
    workMinutes: f.rest.workMinutes,
    softLimitMinutes: f.settings.policy.softWeeklyMinutes,
  };
}

/** One unit's numbers for a coordinator: this unit's minutes only (L18-1, R-HRS-044). */
export interface UnitApprovalView {
  readonly weekKey: string;
  /** This unit's grading allocation for the week now. */
  readonly allocatedMinutes: number;
  /** This unit's work minutes for the week, the requested slot included. */
  readonly workMinutes: number;
  readonly limitMinutes: number;
  /** The unit grading maximum if approved now; 0 when an approval could not succeed. */
  readonly maxGradingMinutes: number;
  /** True exactly when `previewApproval` is ok, so `approve` and this view cannot disagree. */
  readonly approvable: boolean;
}

/**
 * The coordinator's read of the same preview (R-HRS-050): the answer is `previewApproval`'s own,
 * and the numbers are this unit's alone. Nothing here carries another unit's minutes or the
 * all-unit total; only `approvable` and `maxGradingMinutes` reflect them.
 */
// @rule R-HRS-044
export async function previewForUnit(
  tx: HoursTx,
  ctx: Ctx,
  personPath: string,
  unitPath: string,
  input: ApprovalInput,
  deps: Pick<TrailDeps, 'now'>,
): Promise<UnitApprovalView> {
  const f = await facts(tx, ctx, personPath, unitPath, input, deps);
  const preview = toPreview(f);
  const unitWork = f.entries
    .filter((e) => e.unitId === f.p.unitId)
    .reduce((n, e) => n + e.minutes, 0);
  return {
    weekKey: f.weekKey,
    allocatedMinutes: f.current,
    workMinutes: unitWork + f.p.minutes,
    limitMinutes: f.settings.policy.softWeeklyMinutes,
    maxGradingMinutes: preview.ok ? preview.newAllocatedMinutes : 0,
    approvable: preview.ok,
  };
}
