import { requireRole } from '../identity';
import type { Ctx } from '../identity';
import { decideOverCap } from '../rules';
import {
  allocationIn,
  requireCtx,
  requireSameOrg,
  requireUnitIds,
  requireWorkerMember,
  totalAllocated,
} from './allocation';
import { invalidInput, viaRules } from './errors';
import { requireInstantMs, requireSlotIn, requireWorkMinutes } from './input';
import { findEntry, withAllocation, withEntry } from './ledger';
import { ledgerPathOf, parsePersonPath, parseUnitPath } from './paths';
import type { HoursTx, TrailDeps } from './ports';
import { loadOrgHours, weekKeyOf, type OrgHours } from './settings';
import { readLedger, writeLedger } from './store';
import { writeAllocationTrail } from './trail';
import { APPROVAL_REASON, type LedgerDoc } from './types';

export interface ApprovalInput {
  readonly slotPath: string;
  /** Start of the slot (epoch ms) and its credit minutes. */
  readonly startsAt: number;
  readonly minutes: number;
  /** When the request expires (epoch ms); an approval at or after it is refused. */
  readonly requestExpiresAt: number;
  /** Every unit where the worker holds an active membership (their allocations all count). */
  readonly unitIds: readonly string[];
}

export type ApprovalRefusal = 'HOUR_CAP_HARD' | 'REQUEST_EXPIRED' | 'ALLOCATION_TOO_LOW';

export type ApprovalResult =
  | {
      readonly ok: true;
      readonly weekKey: string;
      /** False when the slot was already in the ledger (a retry): nothing was written. */
      readonly changed: boolean;
      readonly allocatedMinutes: number;
      readonly reducedByMinutes: number;
    }
  | { readonly ok: false; readonly reason: ApprovalRefusal };

interface Parsed {
  readonly orgId: string;
  readonly pid: string;
  readonly unitId: string;
  readonly slotPath: string;
  readonly startsAt: number;
  readonly minutes: number;
  readonly expires: number;
  readonly unitIds: readonly string[];
}

/** Checks the caller's role and every input before anything is read. */
function parseApproval(ctx: Ctx, personPath: string, unitPath: string, i: ApprovalInput): Parsed {
  requireCtx(ctx);
  if (typeof i !== 'object' || i === null) throw invalidInput('The approval is not valid.');
  const { orgId, pid } = parsePersonPath(personPath);
  const { unitId } = parseUnitPath(unitPath);
  requireRole(ctx, unitPath, 'unit_admin');
  requireSameOrg(ctx, orgId);
  const unitIds = requireUnitIds(i.unitIds);
  if (!unitIds.includes(unitId)) throw invalidInput('The unit list must include this unit.');
  return {
    orgId,
    pid,
    unitId,
    slotPath: requireSlotIn(orgId, i.slotPath, unitId),
    startsAt: requireInstantMs(i.startsAt, 'start time'),
    minutes: requireWorkMinutes(i.minutes),
    expires: requireInstantMs(i.requestExpiresAt, 'expiry'),
    unitIds,
  };
}

function decide(p: Parsed, s: OrgHours, ledger: LedgerDoc, allocated: number, now: Date) {
  return viaRules(() =>
    decideOverCap({
      allocatedMinutes: allocated,
      workMinutes: ledger.workMinutes,
      slotMinutes: p.minutes,
      softWeeklyMinutes: s.policy.softWeeklyMinutes,
      hardWorkWeeklyMinutes: s.policy.hardWorkWeeklyMinutes,
      requestExpiresAt: p.expires,
      now: now.getTime(),
      hourCeilingMinutes: s.ceilingMinutes,
    }),
  );
}

interface Applied {
  readonly weekKey: string;
  readonly ledger: LedgerDoc;
  readonly current: number;
  readonly reducedBy: number;
}

/** Writes the slot's work and, when needed, the lowered allocation: one write, one trail. */
async function apply(tx: HoursTx, ctx: Ctx, p: Parsed, a: Applied, deps: TrailDeps) {
  const lowered = a.current - a.reducedBy;
  const entry = { slotPath: p.slotPath, unitId: p.unitId, minutes: p.minutes };
  const next = withEntry(a.ledger, entry);
  writeLedger(
    tx,
    p.orgId,
    p.pid,
    a.weekKey,
    a.reducedBy > 0 ? withAllocation(next, p.unitId, lowered) : next,
  );
  if (a.reducedBy === 0) return;
  await writeAllocationTrail(deps, {
    actorId: ctx.pid,
    action: 'ledger.allocationLowered',
    orgId: p.orgId,
    personId: p.pid,
    target: ledgerPathOf(p.orgId, p.pid, a.weekKey),
    unitId: p.unitId,
    weekKey: a.weekKey,
    allocatedMinutes: lowered,
    previousMinutes: a.current,
    reason: APPROVAL_REASON,
  });
}

/**
 * Flow 10: an approval lowers this unit's allocation for the week so that allocated plus work
 * (the slot included) stays within the soft limit, using Rules `decideOverCap`, and adds the
 * slot's work in the SAME write (two writes to one ledger in one transaction would replace each
 * other). It never raises an allocation. It refuses (returns `ok: false`) when the request has
 * expired, when work alone passes the hard limit, or when this unit's allocation is too small to
 * cover the reduction: other units' allocations are not this admin's to change.
 */
export async function lowerAllocationForApproval(
  tx: HoursTx,
  ctx: Ctx,
  personPath: string,
  unitPath: string,
  input: ApprovalInput,
  deps: TrailDeps,
): Promise<ApprovalResult> {
  const p = parseApproval(ctx, personPath, unitPath, input);
  await requireWorkerMember(tx, p.orgId, p.unitId, p.pid);
  const settings = await loadOrgHours(tx, p.orgId);
  const weekKey = weekKeyOf(settings, p.startsAt);
  const ledger = await readLedger(tx, p.orgId, p.pid, weekKey);
  const current = await allocationIn(tx, p.orgId, p.pid, p.unitId, ledger);
  if (findEntry(ledger, p.slotPath) !== undefined)
    return { ok: true, weekKey, changed: false, allocatedMinutes: current, reducedByMinutes: 0 };
  const total = await totalAllocated(tx, p.orgId, p.pid, ledger, p.unitIds);
  const d = decide(p, settings, ledger, total, deps.now());
  if (!d.ok) return d;
  if (d.reducedByMinutes > current) return { ok: false, reason: 'ALLOCATION_TOO_LOW' };
  await apply(tx, ctx, p, { weekKey, ledger, current, reducedBy: d.reducedByMinutes }, deps);
  const allocatedMinutes = current - d.reducedByMinutes;
  return {
    ok: true,
    weekKey,
    changed: true,
    allocatedMinutes,
    reducedByMinutes: d.reducedByMinutes,
  };
}
