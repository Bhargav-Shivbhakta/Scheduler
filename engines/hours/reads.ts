import { recordRead, withAuditedRead } from '../audit';
import type { Disclosure } from '../audit';
import { requireRole } from '../identity';
import type { Ctx } from '../identity';
import { defaultOf, requireCtx } from './allocation';
import { invalidInput } from './errors';
import { readLedger } from './store';
import { ledgerPathOf, parseUnitPath, requireWeekKey } from './paths';
import type { HoursDeps, HoursListDeps } from './ports';
import { loadOrgHours } from './settings';
import { HOURS_CATEGORY, MAX_UNIT_MEMBERS, type LedgerDoc } from './types';

export interface OwnWeek extends LedgerDoc {
  readonly weekKey: string;
}

/**
 * A worker reads their own week: every unit's allocation, the work entries and the totals. A
 * missing ledger document is an empty week (version 0). The read is logged as a `self`
 * disclosure (purpose `inspection`, category `hours`) in the same transaction, and the data is
 * returned only after the log entry was accepted.
 */
export async function readOwnWeek(ctx: Ctx, weekKey: string, deps: HoursDeps): Promise<OwnWeek> {
  requireCtx(ctx);
  const week = requireWeekKey(weekKey);
  const disclosure: Disclosure = {
    subjectIds: [ctx.pid],
    recipient: ctx.pid,
    recipientKind: 'self',
    basis: 'own_record',
    purpose: 'inspection',
    categories: [HOURS_CATEGORY],
  };
  const ledger = await withAuditedRead(
    deps.auditTx,
    ctx,
    ledgerPathOf(ctx.orgId, ctx.pid, week),
    disclosure,
    () => readLedger(deps.tx, ctx.orgId, ctx.pid, week),
    deps,
  );
  return { weekKey: week, ...ledger };
}

/** One worker as a unit admin sees them: this unit's numbers and one all-units flag. */
export interface UnitHoursRow {
  readonly personId: string;
  /** This unit's allocation for the week. */
  readonly allocatedMinutes: number;
  readonly allocationSource: 'set' | 'default';
  /** Work minutes of this unit's slots only. */
  readonly workMinutes: number;
  /** Whether allocated plus work across ALL units is over the soft limit (no breakdown). */
  readonly overSoftLimitAcrossUnits: boolean;
}

export interface UnitHours {
  readonly unitId: string;
  readonly weekKey: string;
  readonly rows: readonly UnitHoursRow[];
}

function workers(listed: readonly { id: string; data: unknown }[]) {
  return listed.filter((m) => {
    const d = m.data as { active?: unknown; roles?: unknown };
    return d.active === true && Array.isArray(d.roles) && d.roles.includes('worker');
  });
}

function rowFor(
  personId: string,
  membership: unknown,
  unitId: string,
  ledger: LedgerDoc,
  soft: number,
): UnitHoursRow {
  const set = Object.hasOwn(ledger.allocatedByUnit, unitId)
    ? ledger.allocatedByUnit[unitId]
    : undefined;
  const allocatedMinutes = set ?? defaultOf(membership);
  const others = Object.entries(ledger.allocatedByUnit)
    .filter(([id]) => id !== unitId)
    .reduce((sum, [, minutes]) => sum + minutes, 0);
  return {
    personId,
    allocatedMinutes,
    allocationSource: set === undefined ? 'default' : 'set',
    workMinutes: ledger.entries
      .filter((e) => e.unitId === unitId)
      .reduce((sum, e) => sum + e.minutes, 0),
    // Other units' defaults are not known here, so only their stored allocations count.
    overSoftLimitAcrossUnits: allocatedMinutes + others + ledger.workMinutes > soft,
  };
}

/**
 * A unit admin reads the active workers of their own unit for one week. Each row shows only this
 * unit's allocation and work and a single flag for the all-units total; other units' breakdowns
 * never appear. At most 500 workers (more is refused). The read is logged as a `school_official`
 * disclosure (purpose `review`, category `hours`) naming every person returned; a unit with no
 * active workers returns no rows and logs nothing, because no person's hours were read.
 */
export async function readUnitHours(
  ctx: Ctx,
  unitPath: string,
  weekKey: string,
  deps: HoursListDeps,
): Promise<UnitHours> {
  requireCtx(ctx);
  const { unitId } = parseUnitPath(unitPath);
  requireRole(ctx, unitPath, 'unit_admin');
  const week = requireWeekKey(weekKey);
  const { policy } = await loadOrgHours(deps.tx, ctx.orgId);
  const members = workers(await deps.tx.list<unknown>(`${unitPath}/memberships`));
  if (members.length > MAX_UNIT_MEMBERS) throw invalidInput('This unit has too many workers.');
  const rows: UnitHoursRow[] = [];
  for (const m of members) {
    const ledger = await readLedger(deps.tx, ctx.orgId, m.id, week);
    rows.push(rowFor(m.id, m.data, unitId, ledger, policy.softWeeklyMinutes));
  }
  if (rows.length > 0) {
    const disclosure: Disclosure = {
      subjectIds: rows.map((r) => r.personId),
      recipient: ctx.pid,
      recipientKind: 'school_official',
      basis: 'legitimate_educational_interest',
      purpose: 'review',
      categories: [HOURS_CATEGORY],
    };
    await recordRead(deps.auditTx, ctx, `${unitPath}/hours/${week}`, disclosure, deps);
  }
  return { unitId, weekKey: week, rows };
}
