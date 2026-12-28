import type { CalendarTx, EventCopy, NewSlotState, SlotPort, SlotTemplate } from '../calendar';
import { parseAssignment, parseSlot } from './docs';
import { BookingError, invalidInput } from './errors';
import { requireTransition } from './lifecycle';
import { assignmentPathOf, isSlotId, parseEventPath, slotsOf } from './paths';
import { MAX_SLOTS_PER_EVENT } from './types';
import type { SlotDoc } from './types';
import { iso, nowMs, requireCount, requireId, requireInstant } from './validate';

const slotPathOf = (eventPath: string, n: number): string => `${slotsOf(eventPath)}/s${n}`;
const SYSTEM = 'system';
/** Check-in closes 10 minutes after the start (P-56); Attendance owns the rule, Booking the copy. */
const CLOSE_AFTER_START_MS = 10 * 60_000;

function checkTemplate(eventPath: string, v: SlotTemplate): void {
  const ref = parseEventPath(eventPath);
  if (v.unitId !== ref.unitId || v.eventId !== ref.eventId)
    throw invalidInput('The slot template does not match the event.');
  requireId(v.offeringId, 'offering');
  requireInstant(v.startsAt, 'slot start');
  requireInstant(v.endsAt, 'slot end');
  if (!Array.isArray(v.locationIds)) throw invalidInput('The locations are not valid.');
  v.locationIds.forEach((l) => requireId(l, 'location'));
  requireCount(v.creditMinutes, 'credit minutes');
  requireCount(v.previousCount, 'previous slot count', 0, MAX_SLOTS_PER_EVENT);
}

/** An existing slot may be rewritten or removed only while it is `closed` or `open`. */
async function loadEditable(tx: CalendarTx, path: string): Promise<SlotDoc> {
  const slot = parseSlot(await tx.get<unknown>(path));
  if (slot.state !== 'closed' && slot.state !== 'open')
    throw new BookingError('SLOT_STATE', 'A slot that is taken cannot be recreated or removed.');
  return slot;
}

function freshSlot(v: SlotTemplate, state: NewSlotState, at: string): SlotDoc {
  return {
    state,
    unitId: v.unitId,
    eventId: v.eventId,
    offeringId: v.offeringId,
    startsAt: v.startsAt,
    endsAt: v.endsAt,
    locationIds: [...v.locationIds],
    held: false,
    creditMinutes: v.creditMinutes,
    version: 1,
    createdAt: at,
    updatedAt: at,
    updatedBy: SYSTEM,
    closeOutBlocked: false,
    checkInClosesAt: closeOf(v.startsAt, v.endsAt),
  };
}

/** `min(start + 10 min, end)`: when check-in closes before any extension (R-CHK-040, P-56). */
export function closeOf(startsAt: string, endsAt: string): string {
  const open = Date.parse(startsAt) + CLOSE_AFTER_START_MS;
  return iso(Math.min(open, Date.parse(endsAt)));
}

function refreshed(old: SlotDoc, v: SlotTemplate, state: NewSlotState, at: string): SlotDoc {
  if (old.state !== state) requireTransition(old.state, state);
  return {
    ...freshSlot(v, state, at),
    held: old.held,
    version: old.version + 1,
    createdAt: old.createdAt,
  };
}

/**
 * After the call the event has exactly `n` slots (s1..sn), all in `state` (T-28), including
 * existing closed slots, which become `open` on a move into the lock window; never fewer than the
 * slots already taken (SLOT_STATE). Existing slots are read from committed data only, so the
 * call never depends on its own transaction's writes.
 */
// @rule R-STF-010, R-STF-017
async function createSlots(
  tx: CalendarTx,
  eventPath: string,
  n: number,
  v: SlotTemplate,
  state: NewSlotState,
  at: string,
): Promise<void> {
  checkTemplate(eventPath, v);
  requireCount(n, 'slot count', 0, MAX_SLOTS_PER_EVENT);
  if (state !== 'closed' && state !== 'open') throw invalidInput('The slot state is not valid.');
  for (let i = 1; i <= Math.max(n, v.previousCount); i += 1) {
    const path = slotPathOf(eventPath, i);
    const old = i <= v.previousCount ? await loadEditable(tx, path) : undefined;
    if (i > n) {
      tx.delete(path);
      tx.delete(assignmentPathOf(path));
    } else {
      tx.set(path, old === undefined ? freshSlot(v, state, at) : refreshed(old, v, state, at));
    }
  }
}

async function openSlots(tx: CalendarTx, eventPath: string, ids: readonly string[], at: string) {
  parseEventPath(eventPath);
  if (!Array.isArray(ids) || ids.length > MAX_SLOTS_PER_EVENT || !ids.every(isSlotId))
    throw invalidInput('The slot IDs are not valid.');
  for (const id of ids) {
    const path = `${slotsOf(eventPath)}/${id}`;
    const slot = parseSlot(await tx.get<unknown>(path));
    if (slot.state === 'open') continue;
    // Only a closed slot opens here; `assigned` to `open` is a drop and belongs to Booking's release.
    if (slot.state !== 'closed')
      throw new BookingError('SLOT_STATE', 'Only a closed slot can be opened.');
    requireTransition(slot.state, 'open');
    tx.set(path, {
      ...slot,
      state: 'open',
      version: slot.version + 1,
      updatedAt: at,
      updatedBy: SYSTEM,
    });
  }
}

/** The event's own fields on each named slot (and the host list on its private assignment). */
async function copyEventToSlots(
  tx: CalendarTx,
  eventPath: string,
  ids: readonly string[],
  v: EventCopy,
  at: string,
): Promise<void> {
  parseEventPath(eventPath);
  if (!Array.isArray(ids) || ids.length > MAX_SLOTS_PER_EVENT || !ids.every(isSlotId))
    throw invalidInput('The slot IDs are not valid.');
  requireInstant(v.startsAt, 'slot start');
  requireInstant(v.endsAt, 'slot end');
  requireCount(v.creditMinutes, 'credit minutes');
  requireCount(v.version, 'event version');
  v.locationIds.forEach((l) => requireId(l, 'location'));
  v.hostIds.forEach((h) => requireId(h, 'host'));
  for (const id of ids) await copyOne(tx, `${slotsOf(eventPath)}/${id}`, v, at);
}

async function copyOne(tx: CalendarTx, path: string, v: EventCopy, at: string): Promise<void> {
  const slot = parseSlot(await tx.get<unknown>(path));
  const { startsAt, endsAt, creditMinutes } = v;
  const checkInClosesAt = closeOf(startsAt, endsAt);
  const next = {
    ...slot,
    startsAt,
    endsAt,
    creditMinutes,
    checkInClosesAt,
    locationIds: [...v.locationIds],
  };
  tx.set(path, { ...next, version: slot.version + 1, updatedAt: at, updatedBy: SYSTEM });
  const raw = await tx.get<unknown>(assignmentPathOf(path));
  if (raw !== undefined)
    tx.set(assignmentPathOf(path), { ...parseAssignment(raw), hostIds: [...v.hostIds] });
}

/** The slot side of Calendar's lifecycle, with the clock injected for `updatedAt`. */
export function createSlotPort(now: () => Date): SlotPort {
  const at = () => iso(nowMs(now));
  return {
    createSlots: (tx, path, n, view, state) => createSlots(tx, path, n, view, state, at()),
    openSlots: (tx, path, ids) => openSlots(tx, path, ids, at()),
    copyEventToSlots: (tx, path, ids, view) => copyEventToSlots(tx, path, ids, view, at()),
  };
}
