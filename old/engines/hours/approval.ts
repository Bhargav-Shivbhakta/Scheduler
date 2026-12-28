import { requireRole } from '../identity';
import type { Ctx } from '../identity';
import { decideOverCap } from '../rules';
import { requireCtx, requireSameOrg } from './allocation';
import { effectiveAllocations, openWeek, sumOf, type OpenedWeek } from './effective';
import { allocationIn, requireWorkerMember } from './membership';
import { invalidInput, viaRules } from './errors';
import { conflict, requireInstantMs, requireSlotIn, requireWorkMinutes } from './input';
import { findEntry, withAllocation, withEntry } from './ledger';
import { ledgerPathOf, parsePersonPath, parseUnitPath } from './paths';
import type { HoursTx, TrailDeps } from './ports';
import { loadOrgHours, weekKeyOf, type OrgHours } from './settings';
import { readLedger, writeLedger } from './store';
import { writeAllocationTrail, writeSnapshotTrail } from './trail';
import { APPROVAL_REASON, type LedgerDoc, type LedgerEntry } from './types';

export interface ApprovalInput {
  readonly slotPath: string;
  /** Start of the slot (epoch ms) and its credit minutes. */
  readonly startsAt: number;
  readonly minutes: number;
  /** When the request expires (epoch ms); an approval at or after it is refused. */
  readonly requestExpiresAt: number;
}

/**
 * Why an approval is refused (returned, never thrown). `ALLOCATION_TOO_LOW` (R-HRS-050): this
 * unit's allocation is smaller than the reduction needed because the rest of the grading is
 * allocated in other units; Booking maps it to a message telling the coordinator to ask the
 * other unit's admin (a cross-unit approval is not in release 1).
 */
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

export interface Parsed {
  readonly orgId: string;
  readonly pid: string;
  readonly unitId: string;
  readonly slotPath: string;
  readonly startsAt: number;
  readonly minutes: number;
  readonly expires: number;
}

/** Checks the caller's role and every input before anything is read. */
export function parseApproval(
  ctx: Ctx,
  personPath: string,
  unitPath: string,
  i: ApprovalInput,
  preview = false,
): Parsed {
  requireCtx(ctx);
  if (typeof i !== 'object' || i === null) throw invalidInput('The approval is not valid.');
  const { orgId, pid } = parsePersonPath(personPath);
  const { unitId } = parseUnitPath(unitPath);
  // A preview is asked by the worker about their own week, or by a unit admin.
  requireRole(ctx, unitPath, preview && ctx.pid === pid ? 'worker' : 'unit_admin');
  requireSameOrg(ctx, orgId);
  return {
    orgId,
    pid,
    unitId,
    slotPath: requireSlotIn(orgId, i.slotPath, unitId),
    startsAt: requireInstantMs(i.startsAt, 'start time'),
    minutes: requireWorkMinutes(i.minutes),
    expires: requireInstantMs(i.requestExpiresAt, 'expiry'),
  };
}

export function decide(p: Parsed, s: OrgHours, ledger: LedgerDoc, allocated: number, now: Date) {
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
  readonly opened: OpenedWeek;
  readonly current: number;
  readonly reducedBy: number;
}

/**
 * Writes the slot's work and, when needed, the lowered allocation: one write, one trail. The
 * entry records the allocation it replaced (`priorMinutes`) so releasing the slot can restore it
 * (R-HRS-049); the audit entry names the slot.
 */
async function apply(tx: HoursTx, ctx: Ctx, p: Parsed, a: Applied, deps: TrailDeps) {
  const lowered = a.current - a.reducedBy;
  const entry = { slotPath: p.slotPath, unitId: p.unitId, minutes: p.minutes };
  const approval = {
    reducedByMinutes: a.reducedBy,
    priorMinutes: a.current,
    approvedAt: deps.now().getTime(),
  };
  const withSlot = withEntry(a.opened.doc, a.reducedBy > 0 ? { ...entry, approval } : entry);
  const doc = a.reducedBy > 0 ? withAllocation(withSlot, p.unitId, lowered) : withSlot;
  writeLedger(tx, p.orgId, p.pid, a.weekKey, doc);
  const target = ledgerPathOf(p.orgId, p.pid, a.weekKey);
  if (a.reducedBy === 0 && a.opened.snapshot)
    return writeSnapshotTrail(deps, {
      actorId: ctx.pid,
      orgId: p.orgId,
      personId: p.pid,
      target,
      weekKey: a.weekKey,
      snapshot: a.opened.snapshot,
    });
  if (a.reducedBy === 0) return;
  await writeAllocationTrail(deps, {
    actorId: ctx.pid,
    action: 'ledger.allocationLowered',
    orgId: p.orgId,
    personId: p.pid,
    target,
    unitId: p.unitId,
    weekKey: a.weekKey,
    allocatedMinutes: lowered,
    previousMinutes: a.current,
    reason: APPROVAL_REASON,
    slotPath: p.slotPath,
    ...(a.opened.snapshot === undefined ? {} : { snapshot: a.opened.snapshot }),
  });
}

/** A retry finds the slot already in the ledger: same unit and minutes is a no-op, else a conflict. */
function retried(found: LedgerEntry, p: Parsed, weekKey: string, current: number): ApprovalResult {
  if (found.unitId !== p.unitId || found.minutes !== p.minutes)
    throw conflict('This slot is already in the ledger with other values.');
  return {
    ok: true,
    weekKey,
    changed: false,
    allocatedMinutes: current,
    reducedByMinutes: found.approval?.reducedByMinutes ?? 0,
  };
}

/**
 * Flow 10: an approval lowers this unit's allocation for the week so that allocated plus work
 * (the slot included) stays within the soft limit, using Rules `decideOverCap`, and adds the
 * slot's work in the SAME write (two writes to one ledger in one transaction would replace each
 * other). The slot is recorded with the allocation it replaced (`priorMinutes`) and named in the
 * audit entry (R-HRS-049). It never raises an allocation. It refuses (returns `ok: false`) when the request has
 * expired, when work alone passes the hard limit, or when this unit's allocation is too small to
 * cover the reduction: other units' allocations are not this admin's to change.
 */
// @rule R-HRS-043, R-HRS-045, R-HRS-047, R-HRS-049, R-HRS-050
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
  const opened = await openWeek(tx, p.orgId, p.pid, ledger);
  const all = await effectiveAllocations(tx, p.orgId, p.pid, opened.doc);
  const current = await allocationIn(tx, p.orgId, p.pid, p.unitId, opened.doc);
  const found = findEntry(ledger, p.slotPath);
  if (found !== undefined) return retried(found, p, weekKey, current);
  const total = sumOf(all);
  const d = decide(p, settings, ledger, total, deps.now());
  if (!d.ok) return d;
  if (d.reducedByMinutes > current) return { ok: false, reason: 'ALLOCATION_TOO_LOW' };
  await apply(tx, ctx, p, { weekKey, opened, current, reducedBy: d.reducedByMinutes }, deps);
  const allocatedMinutes = current - d.reducedByMinutes;
  return {
    ok: true,
    weekKey,
    changed: true,
    allocatedMinutes,
    reducedByMinutes: d.reducedByMinutes,
  };
}
