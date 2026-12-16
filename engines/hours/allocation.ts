import { IdentityError, requireRole } from '../identity';
import type { Ctx } from '../identity';
import { HoursError, invalidInput } from './errors';
import { requireMinutes } from './input';
import { withAllocation } from './ledger';
import {
  isId,
  ledgerPathOf,
  membershipPathOf,
  parsePersonPath,
  parseUnitPath,
  requireId,
  requireWeekKey,
} from './paths';
import type { HoursDeps, HoursTx } from './ports';
import { loadOrgHours } from './settings';
import { readLedger, writeLedger } from './store';
import { writeAllocationTrail } from './trail';
import {
  ALLOCATION_REASONS,
  MAX_UNITS_PER_WEEK,
  type AllocationReason,
  type LedgerDoc,
} from './types';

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

/** A list of 0 to 50 unit IDs, without repeats. */
export function requireUnitIds(value: unknown): readonly string[] {
  const ok = Array.isArray(value) && value.length <= MAX_UNITS_PER_WEEK && value.every(isId);
  if (!ok) throw invalidInput('The unit list is not valid.');
  return [...new Set(value as string[])];
}

/** The default of one membership document (see `defaultAllocation`). */
export function defaultOf(raw: unknown): number {
  const m = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>;
  if (!Array.isArray(m['roles']) || typeof m['active'] !== 'boolean')
    throw new HoursError('MEMBERSHIP_INVALID', 'The membership record is not valid.');
  if (!m['active'] || !m['roles'].includes('worker')) return 0;
  const value = m['defaultGradingMinutesPerWeek'];
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0)
    throw new HoursError('MEMBERSHIP_INVALID', 'The default allocation is not set.');
  return value;
}

/**
 * The worker's own default grading minutes in one unit (R-HRS-011). A missing membership throws
 * NOT_A_MEMBER; an inactive membership or one without the worker role has no allocation (0). An
 * active worker membership without a valid `defaultGradingMinutesPerWeek` throws
 * MEMBERSHIP_INVALID: the default is never invented.
 */
export async function defaultAllocation(
  tx: HoursTx,
  orgId: string,
  unitId: string,
  pid: string,
): Promise<number> {
  const m = await tx.get<unknown>(membershipPathOf(orgId, unitId, pid));
  if (m === undefined) throw new HoursError('NOT_A_MEMBER', 'This person is not in the unit.');
  return defaultOf(m);
}

/** Explicit allocation for the unit in this week's ledger, else the membership default. */
// @rule R-HRS-011
export async function allocationIn(
  tx: HoursTx,
  orgId: string,
  pid: string,
  unitId: string,
  ledger: LedgerDoc,
): Promise<number> {
  const set = Object.hasOwn(ledger.allocatedByUnit, unitId)
    ? ledger.allocatedByUnit[unitId]
    : undefined;
  return set ?? (await defaultAllocation(tx, orgId, unitId, pid));
}

/** The allocation for one unit and week: what was set, or the membership default (R-HRS-011). */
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

/**
 * Total allocation across units: every listed unit (explicit or default) plus every unit that
 * has an explicit allocation in the ledger, so a stored allocation is never left out.
 */
export async function totalAllocated(
  tx: HoursTx,
  orgId: string,
  pid: string,
  ledger: LedgerDoc,
  unitIds: readonly string[],
): Promise<number> {
  const units = new Set([...unitIds, ...Object.keys(ledger.allocatedByUnit)]);
  let total = 0;
  for (const unitId of units) total += await allocationIn(tx, orgId, pid, unitId, ledger);
  return total;
}

/** The person must hold an active worker membership in the unit. */
export async function requireWorkerMember(
  tx: HoursTx,
  orgId: string,
  unitId: string,
  pid: string,
): Promise<void> {
  const m = await tx.get<{ roles?: unknown; active?: unknown }>(
    membershipPathOf(orgId, unitId, pid),
  );
  const ok =
    m !== undefined && m.active === true && Array.isArray(m.roles) && m.roles.includes('worker');
  if (!ok) throw new HoursError('NOT_A_MEMBER', 'This person is not an active worker in the unit.');
}

function requireReason(reason: unknown): AllocationReason {
  if (typeof reason !== 'string' || !(ALLOCATION_REASONS as readonly string[]).includes(reason))
    throw invalidInput('The reason is not one of the accepted codes.');
  return reason as AllocationReason;
}

/**
 * A unit admin sets one worker's allocation in their unit for one week: whole minutes from 0 up
 * to the organization's soft limit, with a fixed reason code. The worker must be an active
 * worker of the unit. Audited with before and after values and emits `ledger.allocationChanged`.
 */
// @rule R-HRS-011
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
  const unit = parseUnitPath(unitPath);
  requireRole(ctx, unitPath, 'unit_admin');
  requireSameOrg(ctx, orgId);
  const week = requireWeekKey(weekKey);
  const allocated = requireMinutes(minutes, 'allocation');
  const code = requireReason(reason);
  const { policy } = await loadOrgHours(deps.tx, orgId);
  if (allocated > policy.softWeeklyMinutes)
    throw invalidInput('The allocation is above the soft weekly limit.');
  await requireWorkerMember(deps.tx, orgId, unit.unitId, pid);
  const ledger = await readLedger(deps.tx, orgId, pid, week);
  const previous = Object.hasOwn(ledger.allocatedByUnit, unit.unitId)
    ? ledger.allocatedByUnit[unit.unitId]
    : undefined;
  writeLedger(deps.tx, orgId, pid, week, withAllocation(ledger, unit.unitId, allocated));
  await writeAllocationTrail(deps, {
    actorId: ctx.pid,
    action: 'ledger.setAllocation',
    orgId,
    personId: pid,
    target: ledgerPathOf(orgId, pid, week),
    unitId: unit.unitId,
    weekKey: week,
    allocatedMinutes: allocated,
    previousMinutes: previous,
    reason: code,
  });
  return { weekKey: week, allocatedMinutes: allocated, previousMinutes: previous };
}
