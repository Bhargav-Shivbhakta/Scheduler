import { validateBusyBlock } from '../rules';
import type { BusyBlock } from '../rules';
import { recordInvalid, viaRules } from './errors';
import { SLOT_STATES } from './types';
import type { AssignmentDoc, BookedSlot, BookingDoc, SlotDoc, SlotState } from './types';
import { asRecord, isId } from './validate';

const isCount = (v: unknown): v is number =>
  typeof v === 'number' && Number.isSafeInteger(v) && v >= 0;
const isIso = (v: unknown): v is string => typeof v === 'string' && !Number.isNaN(Date.parse(v));
const strings = (v: unknown): v is string[] => Array.isArray(v) && v.every((x) => isId(x));

/** The stored slot, or RECORD_INVALID. Nothing is defaulted: a missing field fails closed. */
// @rule R-CHK-023
export function parseSlot(raw: unknown): SlotDoc {
  const s = asRecord(raw);
  const ok =
    s !== undefined &&
    SLOT_STATES.includes(s['state'] as SlotState) &&
    isId(s['unitId']) &&
    isId(s['eventId']) &&
    isId(s['offeringId']) &&
    isIso(s['startsAt']) &&
    isIso(s['endsAt']) &&
    strings(s['locationIds']) &&
    (s['holdUntil'] === null || isIso(s['holdUntil'])) &&
    isCount(s['creditMinutes']) &&
    isCount(s['version']) &&
    typeof s['closeOutBlocked'] === 'boolean';
  if (!ok) throw recordInvalid('slot');
  return raw as SlotDoc;
}

/** The private assignment; a missing document is an empty one (nobody holds the slot). */
export function parseAssignment(raw: unknown): AssignmentDoc {
  if (raw === undefined) return { assigneeId: null, hostIds: [], claimedAt: null, holdBy: null };
  const a = asRecord(raw);
  const ok =
    a !== undefined &&
    (a['assigneeId'] === null || isId(a['assigneeId'])) &&
    (a['holdBy'] === null || isId(a['holdBy'])) &&
    (a['claimedAt'] === null || isIso(a['claimedAt'])) &&
    strings(a['hostIds']);
  if (!ok) throw recordInvalid('assignment');
  return raw as AssignmentDoc;
}

function parseBooked(raw: unknown): BookedSlot {
  const a = asRecord(raw);
  const ok =
    a !== undefined &&
    typeof a['slotPath'] === 'string' &&
    isId(a['unitId']) &&
    isId(a['eventId']) &&
    isCount(a['startsAt']) &&
    isCount(a['endsAt']) &&
    (a['endsAt'] as number) > (a['startsAt'] as number) &&
    isCount(a['minutes']) &&
    isCount(a['bufferMinutes']) &&
    isCount(a['eventVersion']);
  if (!ok) throw recordInvalid('booking');
  return raw as BookedSlot;
}

function parseHold(raw: unknown): BookingDoc['activeHold'] {
  if (raw === null) return null;
  const h = asRecord(raw);
  if (h === undefined || typeof h['slotPath'] !== 'string' || !isCount(h['until']))
    throw recordInvalid('booking');
  return raw as BookingDoc['activeHold'];
}

/** The stored booking record, validated field by field; busy patterns go through Rules. */
export function parseBooking(raw: unknown): BookingDoc {
  const b = asRecord(raw);
  const ok =
    b !== undefined &&
    Array.isArray(b['assignments']) &&
    Array.isArray(b['busyIntervals']) &&
    strings(b['enrolledOfferingIds']) &&
    isCount(b['pendingSurveyCount']) &&
    isCount(b['holdsToday']) &&
    isCount(b['version']) &&
    (b['holdsDayKey'] === null || typeof b['holdsDayKey'] === 'string');
  if (!ok) throw recordInvalid('booking');
  const assignments = (b['assignments'] as unknown[]).map(parseBooked);
  const busy: BusyBlock[] = (b['busyIntervals'] as unknown[]).map((x) =>
    viaRules(() => validateBusyBlock(x)),
  );
  const activeHold = parseHold(b['activeHold']);
  return { ...(raw as BookingDoc), assignments, busyIntervals: busy, activeHold };
}
