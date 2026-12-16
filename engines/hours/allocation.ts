import { IdentityError, requireRole } from '../identity';
import type { Ctx } from '../identity';
import { HoursError, invalidInput } from './errors';
import { effectiveAllocations, openWeek, sumOf } from './effective';
import { allocationIn, requireWorkerMember } from './membership';
import { requireMinutes } from './input';
import { withAllocation } from './ledger';
import {
  isId,
  ledgerPathOf,
  parsePersonPath,
  parseUnitPath,
  requireId,
  requireWeekKey,
} from './paths';
import type { HoursDeps, HoursTx } from './ports';
import { loadOrgHours, weekKeyOf, type OrgHours } from './settings';
import { readLedger, writeLedger } from './store';
import { writeAllocationTrail } from './trail';
import { ALLOCATION_REASONS, type AllocationReason, type LedgerDoc } from './types';

export interface AllocationResult {
  readonly weekKey: string;
  readonly allocatedMinutes: number;
  /** The explicit allocation before this change; undefined when none was set for the week. */
  readonly previousMinutes: number | undefined;
}

/** The caller must be a signed-in person of an organization (checked before any role). */
export function requireCtx(ctx: Ctx): void {
  const ok = typeof ctx === 'object' && ctx !== null && isId(ctx.orgId) && isId(ctx.pid);
  if (!ok || typeof ctx.units !== 'object' || ctx.units === null)
    throw invalidInput('The caller is not valid.');
}

export function requireSameOrg(ctx: Ctx, orgId: string): void {
  if (orgId !== ctx.orgId)
    throw new IdentityError('NOT_AUTHORIZED', 'You do not have access to this.');
}

/** The allocation for one unit and week: what was set, or the membership default (R-HRS-011). */
// @rule R-HRS-045
export async function allocationFor(
  tx: HoursTx,
  personPath: string,
  unitId: string,
  weekKey: string,
): Promise<number> {
  const { orgId, pid } = parsePersonPath(personPath);
  const unit = requireId(unitId, 'unit');
  const ledger = await readLedger(tx, orgId, pid, requireWeekKey(weekKey));
  return allocationIn(tx, orgId, pid, unit, ledger);
}

function requireReason(reason: unknown): AllocationReason {
  if (typeof reason !== 'string' || !(ALLOCATION_REASONS as readonly string[]).includes(reason))
    throw invalidInput('The reason is not one of the accepted codes.');
  return reason as AllocationReason;
}

/**
 * The two refusals of R-HRS-048: a change that would put allocated minutes across all units plus
 * work over the soft limit (HOUR_CAP_SOFT), and a change to a past week unless it is a correction.
 */
// @rule R-HRS-048
async function checkChange(
  tx: HoursTx,
  p: { orgId: string; pid: string; unitId: string; week: string; minutes: number },
  ctx: { settings: OrgHours; ledger: LedgerDoc; now: Date; reason: AllocationReason },
): Promise<void> {
  const current = weekKeyOf(ctx.settings, ctx.now.getTime());
  if (p.week < current && ctx.reason !== 'correction')
    throw new HoursError('WEEK_IN_PAST', 'Only a correction may change a past week.');
  const all = await effectiveAllocations(tx, p.orgId, p.pid, ctx.ledger);
  const total = sumOf({ ...all, [p.unitId]: p.minutes }) + ctx.ledger.workMinutes;
  if (total > ctx.settings.policy.softWeeklyMinutes)
    throw new HoursError('HOUR_CAP_SOFT', 'Allocated plus work minutes would pass the soft limit.');
}

/**
 * A unit admin sets one worker's allocation in their unit for one week: whole minutes, a fixed
 * reason code, refused when allocated (all units) plus work would pass the soft limit or when the
 * week is in the past and the reason is not `correction`. The worker must be an active worker of
 * the unit. The first write to a week snapshots every unit's allocation (R-HRS-047). Audited with
 * before and after values and emits `ledger.allocationChanged`.
 */
// @rule R-HRS-011, R-HRS-043, R-HRS-045, R-HRS-047, R-HRS-048
export async function setAllocation(
  ctx: Ctx,
  personPath: string,
  unitPath: string,
  weekKey: string,
  minutes: number,
  reason: string,
  deps: HoursDeps,
): Promise<AllocationResult> {
  requireCtx(ctx);
  const { orgId, pid } = parsePersonPath(personPath);
  const { unitId } = parseUnitPath(unitPath);
  requireRole(ctx, unitPath, 'unit_admin');
  requireSameOrg(ctx, orgId);
  const week = requireWeekKey(weekKey);
  const allocated = requireMinutes(minutes, 'allocation');
  const code = requireReason(reason);
  const settings = await loadOrgHours(deps.tx, orgId);
  await requireWorkerMember(deps.tx, orgId, unitId, pid);
  const ledger = await readLedger(deps.tx, orgId, pid, week);
  const target = { orgId, pid, unitId, week, minutes: allocated };
  await checkChange(deps.tx, target, { settings, ledger, now: deps.now(), reason: code });
  const previous = Object.hasOwn(ledger.allocatedByUnit, unitId)
    ? ledger.allocatedByUnit[unitId]
    : undefined;
  const opened = await openWeek(deps.tx, orgId, pid, ledger);
  writeLedger(deps.tx, orgId, pid, week, withAllocation(opened.doc, unitId, allocated));
  const base = { actorId: ctx.pid, action: 'ledger.setAllocation', orgId, personId: pid };
  await writeAllocationTrail(deps, {
    ...base,
    target: ledgerPathOf(orgId, pid, week),
    unitId,
    weekKey: week,
    allocatedMinutes: allocated,
    previousMinutes: previous,
    reason: code,
    ...(opened.snapshot === undefined ? {} : { snapshot: opened.snapshot }),
  });
  return { weekKey: week, allocatedMinutes: allocated, previousMinutes: previous };
}
