import { HoursError } from './errors';
import { conflict, requireInstantMs, requireSlotIn, requireWorkMinutes } from './input';
import { findEntry, withEntry, withEntryMinutes, withoutEntry } from './ledger';
import { parsePersonPath } from './paths';
import type { HoursTx } from './ports';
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
 * LEDGER_CONFLICT instead of hiding the difference. It does not check hour limits (Rules does,
 * in Booking) and cannot see the same slot in another week (use `moveWork` to move one).
 */
// @rule R-HRS-036, R-HRS-041
export async function addWork(
  tx: HoursTx,
  personPath: string,
  slotPath: string,
  unitId: string,
  startsAt: number,
  minutes: number,
): Promise<WorkResult> {
  const { orgId, pid } = parsePersonPath(personPath);
  requireSlotIn(orgId, slotPath, unitId);
  const at = requireInstantMs(startsAt, 'start time');
  const credit = requireWorkMinutes(minutes);
  const weekKey = weekKeyOf(await loadOrgHours(tx, orgId), at);
  const doc = await readLedger(tx, orgId, pid, weekKey);
  const found = findEntry(doc, slotPath);
  if (found === undefined) {
    writeLedger(tx, orgId, pid, weekKey, withEntry(doc, { slotPath, unitId, minutes: credit }));
    return { weekKey, changed: true };
  }
  if (found.unitId !== unitId || found.minutes !== credit)
    throw conflict('This slot is already in the ledger with other values.');
  return { weekKey, changed: false };
}

/**
 * Removes one slot's work from the week it started in. Idempotent: a slot that is not there
 * changes nothing, and no document is written.
 */
export async function removeWork(
  tx: HoursTx,
  personPath: string,
  slotPath: string,
  startsAt: number,
): Promise<WorkResult> {
  const { orgId, pid } = parsePersonPath(personPath);
  requireSlotIn(orgId, slotPath);
  const at = requireInstantMs(startsAt, 'start time');
  const weekKey = weekKeyOf(await loadOrgHours(tx, orgId), at);
  const doc = await readLedger(tx, orgId, pid, weekKey);
  if (findEntry(doc, slotPath) === undefined) return { weekKey, changed: false };
  writeLedger(tx, orgId, pid, weekKey, withoutEntry(doc, slotPath));
  return { weekKey, changed: true };
}

/**
 * Admin change of a slot: the entry leaves the week of `oldStartsAt` and joins the week of
 * `newStartsAt` with `newMinutes`, in the caller's transaction (one write when the week stays).
 * A retry that finds the entry already moved changes nothing; an entry found nowhere throws
 * WORK_NOT_FOUND, so hours are never lost (R-HRS-016 side).
 */
export async function moveWork(
  tx: HoursTx,
  personPath: string,
  slotPath: string,
  oldStartsAt: number,
  newStartsAt: number,
  newMinutes: number,
): Promise<MoveResult> {
  const { orgId, pid } = parsePersonPath(personPath);
  requireSlotIn(orgId, slotPath);
  const settings = await loadOrgHours(tx, orgId);
  const fromWeekKey = weekKeyOf(settings, requireInstantMs(oldStartsAt, 'old start time'));
  const toWeekKey = weekKeyOf(settings, requireInstantMs(newStartsAt, 'new start time'));
  const minutes = requireWorkMinutes(newMinutes);
  const from = await readLedger(tx, orgId, pid, fromWeekKey);
  const old = findEntry(from, slotPath);
  if (fromWeekKey === toWeekKey) {
    if (old === undefined)
      throw new HoursError('WORK_NOT_FOUND', 'This slot is not in the ledger.');
    if (old.minutes === minutes) return { fromWeekKey, toWeekKey, changed: false };
    writeLedger(tx, orgId, pid, toWeekKey, withEntryMinutes(from, slotPath, minutes));
    return { fromWeekKey, toWeekKey, changed: true };
  }
  const to = await readLedger(tx, orgId, pid, toWeekKey);
  const there = findEntry(to, slotPath);
  if (old === undefined) {
    if (there?.minutes === minutes) return { fromWeekKey, toWeekKey, changed: false };
    throw new HoursError('WORK_NOT_FOUND', 'This slot is not in the ledger.');
  }
  if (there !== undefined) throw conflict('This slot is already in the new week.');
  writeLedger(tx, orgId, pid, fromWeekKey, withoutEntry(from, slotPath));
  writeLedger(tx, orgId, pid, toWeekKey, withEntry(to, { ...old, minutes }));
  return { fromWeekKey, toWeekKey, changed: true };
}
