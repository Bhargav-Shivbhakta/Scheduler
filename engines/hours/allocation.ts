import { IdentityError, requireRole } from '../identity';
import type { Ctx } from '../identity';
import { HoursError, invalidInput } from './errors';
import { effectiveAllocations, openWeek, sumOf } from './effective';
import { allocationIn, requireWorkerMember } from './membership';
import { requireMinutes } from './input';
import { withAdminSet, withAllocation, withOverSoftLimit } from './ledger';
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
import { writeAllocationTrail, writeNoticeTrail } from './trail';
import {
  ALLOCATION_REASONS,
  type AllocationReason,
  type LedgerDoc,
  type SnapshotItem,
} from './types';

export interface AllocationResult {
  readonly weekKey: string;
  readonly allocatedMinutes: number;
  /** The unit's allocation before this change (its membership default when none was stored). */
  readonly previousMinutes: number;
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
 * The rules of R-HRS-048. A past week changes only with reason `correction`. A decrease is
 * always allowed. An increase that puts allocated minutes across all units plus work over the
 * soft limit is refused (HOUR_CAP_SOFT), except a `correction`, which is allowed and reported as
 * over the limit. Returns the unit's allocation before the change (the default when none was
 * stored) and whether the change leaves the week over the soft limit.
 */
// @rule R-HRS-048
async function checkChange(
  tx: HoursTx,
  p: { orgId: string; pid: string; unitId: string; week: string; minutes: number },
  ctx: { settings: OrgHours; ledger: LedgerDoc; now: Date; reason: AllocationReason },
): Promise<{ previous: number; over: boolean }> {
  const current = weekKeyOf(ctx.settings, ctx.now.getTime());
  if (p.week < current && ctx.reason !== 'correction')
    throw new HoursError('WEEK_IN_PAST', 'Only a correction may change a past week.');
  const all = await effectiveAllocations(tx, p.orgId, p.pid, ctx.ledger);
  const previous = all[p.unitId] as number;
  const total = sumOf({ ...all, [p.unitId]: p.minutes }) + ctx.ledger.workMinutes;
  const over = p.minutes > previous && total > ctx.settings.policy.softWeeklyMinutes;
  if (over && ctx.reason !== 'correction')
    throw new HoursError('HOUR_CAP_SOFT', 'Allocated plus work minutes would pass the soft limit.');
  return { previous, over };
}

interface Change {
  readonly orgId: string;
  readonly pid: string;
  readonly unitId: string;
  readonly week: string;
  readonly minutes: number;
  readonly reason: AllocationReason;
}

/** Checks the caller's role and every input before anything is read. */
function parseChange(
  ctx: Ctx,
  personPath: string,
  unitPath: string,
  weekKey: string,
  minutes: number,
  reason: string,
): Change {
  requireCtx(ctx);
  const { orgId, pid } = parsePersonPath(personPath);
  const { unitId } = parseUnitPath(unitPath);
  requireRole(ctx, unitPath, 'unit_admin');
  requireSameOrg(ctx, orgId);
  const week = requireWeekKey(weekKey);
  return {
    orgId,
    pid,
    unitId,
    week,
    minutes: requireMinutes(minutes, 'allocation'),
    reason: requireReason(reason),
  };
}

/**
 * A unit admin sets one worker's allocation in their unit for one week: whole minutes, a fixed
 * reason code. A decrease is always allowed; an increase that would put allocated (all units)
 * plus work over the soft limit is refused, except a `correction`, which is allowed, flagged on
 * the ledger and reported (`ledger.overSoftLimit`). A past week changes only with a correction.
 * The worker must be an active worker of the unit. The first write to a week snapshots every
 * unit's allocation (R-HRS-047). The time of the change is kept so a later release of an approval
 * restores nothing over it (R-HRS-049). Audited with before (the default when none was set) and
 * after values; emits `ledger.allocationChanged`.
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
  const c = parseChange(ctx, personPath, unitPath, weekKey, minutes, reason);
  const { orgId, pid, unitId, week } = c;
  const settings = await loadOrgHours(deps.tx, orgId);
  await requireWorkerMember(deps.tx, orgId, unitId, pid);
  const ledger = await readLedger(deps.tx, orgId, pid, week);
  const now = deps.now();
  const checked = await checkChange(deps.tx, c, { settings, ledger, now, reason: c.reason });
  const opened = await openWeek(deps.tx, orgId, pid, ledger);
  const changed = withAdminSet(
    withAllocation(opened.doc, unitId, c.minutes),
    unitId,
    now.getTime(),
  );
  writeLedger(deps.tx, orgId, pid, week, checked.over ? withOverSoftLimit(changed) : changed);
  const trail = { ...c, actorId: ctx.pid, ...checked, snapshot: opened.snapshot };
  await trailChange(deps, trail);
  return { weekKey: week, allocatedMinutes: c.minutes, previousMinutes: checked.previous };
}

async function trailChange(
  deps: HoursDeps,
  t: Change & { actorId: string; previous: number; over: boolean; snapshot?: SnapshotItem[] },
): Promise<void> {
  const target = ledgerPathOf(t.orgId, t.pid, t.week);
  const at = {
    actorId: t.actorId,
    orgId: t.orgId,
    personId: t.pid,
    unitId: t.unitId,
    weekKey: t.week,
  };
  await writeAllocationTrail(deps, {
    ...at,
    action: 'ledger.setAllocation',
    target,
    allocatedMinutes: t.minutes,
    previousMinutes: t.previous,
    reason: t.reason,
    ...(t.snapshot === undefined ? {} : { snapshot: t.snapshot }),
  });
  if (t.over)
    await writeNoticeTrail(deps, {
      ...at,
      action: 'ledger.overSoftLimit',
      target,
      allocatedMinutes: t.minutes,
    });
}
