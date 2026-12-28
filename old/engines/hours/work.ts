import { HoursError } from './errors';
import { conflict, requireInstantMs, requireSlotIn, requireWorkMinutes } from './input';
import { findEntry, withEntry, withEntryMinutes } from './ledger';
import type { LedgerDoc } from './types';
import { parsePersonPath } from './paths';
import type { HoursTx, WorkDeps } from './ports';
import { releaseSlot, trailReleased, writeOpened } from './release';
import { loadOrgHours, weekKeyOf } from './settings';
import { readLedger, writeLedger } from './store';

export interface WorkResult {
  readonly weekKey: string;
  /** False when the call found the ledger already as asked (a retry) and wrote nothing. */
  readonly changed: boolean;
}

export interface MoveResult {
  readonly fromWeekKey: string;
  readonly toWeekKey: string;
  readonly changed: boolean;
}

/**
 * Adds one slot's work to the week the slot starts in (the organization's own week and time
 * zone, read here, never from the caller). Idempotent by `slotPath`: a slot already present with
 * the same unit and minutes changes nothing; the same slot with other values throws
 * LEDGER_CONFLICT instead of hiding the difference. The first write to a week snapshots every
 * unit's allocation and audits it (`deps.actorId` is the person acting). It does not check hour
 * limits (Rules does, in Booking) and cannot see the same slot in another week (use `moveWork`).
 */
// @rule R-HRS-036, R-HRS-041, R-HRS-042, R-HRS-045
export async function addWork(
  tx: HoursTx,
  personPath: string,
  slotPath: string,
  unitId: string,
  startsAt: number,
  minutes: number,
  deps: WorkDeps,
): Promise<WorkResult> {
  const { orgId, pid } = parsePersonPath(personPath);
  requireSlotIn(orgId, slotPath, unitId);
  const at = requireInstantMs(startsAt, 'start time');
  const credit = requireWorkMinutes(minutes);
  const weekKey = weekKeyOf(await loadOrgHours(tx, orgId), at);
  const doc = await readLedger(tx, orgId, pid, weekKey);
  const found = findEntry(doc, slotPath);
  if (found === undefined) {
    const entry = { slotPath, unitId, minutes: credit };
    await writeOpened(tx, { orgId, pid, weekKey }, doc, (d) => withEntry(d, entry), deps);
    return { weekKey, changed: true };
  }
  if (found.unitId !== unitId || found.minutes !== credit)
    throw conflict('This slot is already in the ledger with other values.');
  return { weekKey, changed: false };
}

/**
 * Removes one slot's work from the week it started in. Idempotent: a slot that is not there
 * changes nothing, and no document is written. If an approval lowered the unit's allocation for
 * this slot, the allocation is restored in the same write (R-HRS-049) and audited.
 */
// @rule R-HRS-042, R-HRS-045, R-HRS-049
export async function removeWork(
  tx: HoursTx,
  personPath: string,
  slotPath: string,
  startsAt: number,
  deps: WorkDeps,
): Promise<WorkResult> {
  const { orgId, pid } = parsePersonPath(personPath);
  requireSlotIn(orgId, slotPath);
  const at = requireInstantMs(startsAt, 'start time');
  const settings = await loadOrgHours(tx, orgId);
  const weekKey = weekKeyOf(settings, at);
  const doc = await readLedger(tx, orgId, pid, weekKey);
  if (findEntry(doc, slotPath) === undefined) return { weekKey, changed: false };
  const soft = settings.policy.softWeeklyMinutes;
  const released = await releaseSlot(tx, { orgId, pid }, doc, slotPath, soft);
  writeLedger(tx, orgId, pid, weekKey, released.doc);
  await trailReleased(deps, { orgId, pid, weekKey }, slotPath, released);
  return { weekKey, changed: true };
}

/**
 * Flow 10 name for releasing an approved slot: removes the slot's work and restores the unit's
 * allocation to its prior value, capped at the soft limit, in one write (R-HRS-049). Identical to
 * `removeWork`, which restores automatically, so Booking calls exactly one of them.
 */
// @rule R-HRS-049
export const restoreApprovalAllocation = removeWork;

/** One week, new minutes (an admin change that keeps the slot in its week). */
async function changeMinutes(
  tx: HoursTx,
  at: { orgId: string; pid: string; weekKey: string },
  ledger: LedgerDoc,
  slotPath: string,
  minutes: number,
): Promise<MoveResult> {
  const old = findEntry(ledger, slotPath);
  const keys = { fromWeekKey: at.weekKey, toWeekKey: at.weekKey };
  if (old === undefined) throw new HoursError('WORK_NOT_FOUND', 'This slot is not in the ledger.');
  if (old.minutes === minutes) return { ...keys, changed: false };
  writeLedger(tx, at.orgId, at.pid, at.weekKey, withEntryMinutes(ledger, slotPath, minutes));
  return { ...keys, changed: true };
}

/**
 * Admin change of a slot: the entry leaves the week of `oldStartsAt` and joins the week of
 * `newStartsAt` with `newMinutes`, in the caller's transaction (one write when the week stays).
 * Leaving a week restores an approval-lowered allocation (R-HRS-049); a week opened by the move
 * is snapshotted. A retry that finds the entry already moved changes nothing; an entry found
 * nowhere throws WORK_NOT_FOUND, so hours are never lost (R-HRS-070 side).
 */
// @rule R-HRS-042, R-HRS-045, R-HRS-049
export async function moveWork(
  tx: HoursTx,
  personPath: string,
  slotPath: string,
  oldStartsAt: number,
  newStartsAt: number,
  newMinutes: number,
  deps: WorkDeps,
): Promise<MoveResult> {
  const { orgId, pid } = parsePersonPath(personPath);
  requireSlotIn(orgId, slotPath);
  const settings = await loadOrgHours(tx, orgId);
  const fromWeekKey = weekKeyOf(settings, requireInstantMs(oldStartsAt, 'old start time'));
  const toWeekKey = weekKeyOf(settings, requireInstantMs(newStartsAt, 'new start time'));
  const minutes = requireWorkMinutes(newMinutes);
  const from = await readLedger(tx, orgId, pid, fromWeekKey);
  if (fromWeekKey === toWeekKey)
    return changeMinutes(tx, { orgId, pid, weekKey: toWeekKey }, from, slotPath, minutes);
  const to = await readLedger(tx, orgId, pid, toWeekKey);
  const old = findEntry(from, slotPath);
  const there = findEntry(to, slotPath);
  if (old === undefined) {
    if (there?.minutes === minutes) return { fromWeekKey, toWeekKey, changed: false };
    throw new HoursError('WORK_NOT_FOUND', 'This slot is not in the ledger.');
  }
  if (there !== undefined) throw conflict('This slot is already in the new week.');
  const soft = settings.policy.softWeeklyMinutes;
  const released = await releaseSlot(tx, { orgId, pid }, from, slotPath, soft);
  writeLedger(tx, orgId, pid, fromWeekKey, released.doc);
  await trailReleased(deps, { orgId, pid, weekKey: fromWeekKey }, slotPath, released);
  const entry = { slotPath, unitId: old.unitId, minutes };
  await writeOpened(tx, { orgId, pid, weekKey: toWeekKey }, to, (d) => withEntry(d, entry), deps);
  return { fromWeekKey, toWeekKey, changed: true };
}
