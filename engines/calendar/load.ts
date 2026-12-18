import { DEFAULT_UNIT_POLICY, localDateKey, validateUnitPolicy } from '../rules';
import type { UnitPolicy } from '../rules';
import { invalidInput, viaRules } from './errors';
import { policyPathOf, profilePathOf } from './paths';
import type { CalendarTx } from './ports';
import type { EventDoc, OfferingDoc } from './types';

/** Check-in opens, and the event freezes, this many minutes before the start (P-56). */
export const CHECKIN_FREEZE_MINUTES = 15;
const STATUSES = ['scheduled', 'locked', 'changing', 'cancelled', 'completed'];
const POLICY_KEYS = Object.keys(DEFAULT_UNIT_POLICY);

/** The unit policy; only the fields the policy validator knows are read (other settings stay). */
export async function loadUnitPolicy(
  tx: CalendarTx,
  orgId: string,
  unitId: string,
): Promise<UnitPolicy> {
  const doc = await tx.get<Record<string, unknown>>(policyPathOf(orgId, unitId));
  if (doc === undefined) throw invalidInput('This unit has no policy yet.');
  return viaRules(() =>
    validateUnitPolicy(Object.fromEntries(POLICY_KEYS.map((k) => [k, doc[k]]))),
  );
}

/**
 * The unit's check-in window in whole minutes (`checkInWindow`). A missing or invalid value
 * fails closed: without it the engine cannot tell when an event is frozen.
 */
export async function loadCheckInWindow(
  tx: CalendarTx,
  orgId: string,
  unitId: string,
): Promise<number> {
  const doc = await tx.get<Record<string, unknown>>(policyPathOf(orgId, unitId));
  const w = doc?.['checkInWindow'];
  // Fixed by the product (P-56): the freeze starts 15 minutes before the start (R-EXM-042).
  if (w !== CHECKIN_FREEZE_MINUTES) throw invalidInput('This unit has no valid check-in window.');
  return w;
}

/** The organization's IANA time zone; it must exist and be valid (never defaulted). */
export async function loadTimeZone(tx: CalendarTx, orgId: string, now: Date): Promise<string> {
  const profile = await tx.get<{ timezone?: unknown }>(profilePathOf(orgId));
  const zone = profile?.timezone;
  if (typeof zone !== 'string') throw invalidInput('The organization time zone is not set.');
  viaRules(() => localDateKey(now.getTime(), zone));
  return zone;
}

function isEventDoc(raw: Record<string, unknown>): boolean {
  const strings = ['offeringId', 'unitId', 'kind', 'startsAt', 'endsAt', 'lockAt', 'createdAt'];
  return (
    strings.every((k) => typeof raw[k] === 'string') &&
    Array.isArray(raw['hostIds']) &&
    Array.isArray(raw['locationIds']) &&
    Array.isArray(raw['alertsSent']) &&
    typeof raw['status'] === 'string' &&
    STATUSES.includes(raw['status']) &&
    Number.isSafeInteger(raw['version']) &&
    Number.isSafeInteger(raw['headcount']) &&
    Number.isSafeInteger(raw['requestedExtraSlots'])
  );
}

/** Loads one event and refuses a stored document that is not shaped like an event. */
export async function loadEvent(tx: CalendarTx, path: string): Promise<EventDoc> {
  const raw = await tx.get<Record<string, unknown>>(path);
  if (raw === undefined) throw invalidInput('This event does not exist.');
  if (!isEventDoc(raw)) throw invalidInput('This event record is not valid.');
  return raw as unknown as EventDoc;
}

export async function loadOffering(tx: CalendarTx, path: string): Promise<OfferingDoc> {
  const raw = await tx.get<Record<string, unknown>>(path);
  if (raw === undefined) throw invalidInput('This offering does not exist.');
  const ok =
    Array.isArray(raw['hostIds']) &&
    Array.isArray(raw['pattern']) &&
    Number.isSafeInteger(raw['enrollment']) &&
    (raw['locationId'] === null || typeof raw['locationId'] === 'string');
  if (!ok) throw invalidInput('This offering record is not valid.');
  return raw as unknown as OfferingDoc;
}

/** Every room must exist in the organization's locations (`orgs/{o}/locations/{id}`). */
// @rule R-EXM-035
export async function requireRooms(
  tx: CalendarTx,
  orgId: string,
  ids: readonly string[],
): Promise<void> {
  for (const id of ids) {
    if ((await tx.get(`orgs/${orgId}/locations/${id}`)) === undefined)
      throw invalidInput('A chosen room does not exist.');
  }
}
