import {
  DEFAULT_ORG_POLICY,
  DEFAULT_UNIT_POLICY,
  localDateKey,
  validateOrgPolicy,
  validateUnitPolicy,
  weekKeyFor,
} from '../rules';
import type { EventStatus, OrgPolicy, UnitPolicy, WeekLedger } from '../rules';
import { ledgerView } from '../hours';
import { parseAssignment, parseBooking, parseSlot } from './docs';
import { invalidInput, recordInvalid, viaRules, BookingError } from './errors';
import {
  assignmentPathOf,
  bookingPathOf,
  eventPathOf,
  membershipPathOf,
  parseSlotPath,
  personPathOf,
  unitPathOf,
} from './paths';
import type { SlotRef } from './paths';
import type { BookingTx, ReadOnlyTx } from './ports';
import type { AssignmentDoc, BookingDoc, SlotDoc } from './types';
import { asRecord, isId, requireInstant } from './validate';

const STATUSES: readonly string[] = ['scheduled', 'locked', 'changing', 'cancelled', 'completed'];
const UNIT_KEYS = Object.keys(DEFAULT_UNIT_POLICY);
const ORG_KEYS = Object.keys(DEFAULT_ORG_POLICY);

/** The event fields Booking reads (the stored event has more). Times are epoch ms. */
export interface EventState {
  readonly status: EventStatus;
  readonly startsAt: number;
  readonly endsAt: number;
  readonly hostIds: readonly string[];
  readonly version: number;
  readonly cancelling: boolean;
}

export interface Env {
  readonly ref: SlotRef;
  readonly slotPath: string;
  readonly eventPath: string;
  readonly unitPath: string;
  readonly slot: SlotDoc;
  readonly assignment: AssignmentDoc;
  readonly event: EventState;
  readonly unitPolicy: UnitPolicy;
  readonly orgPolicy: OrgPolicy;
  readonly ceilingMinutes: number | undefined;
  readonly timeZone: string;
  readonly surveysEnabled: boolean;
  /** The slot's offering as it is now: its term and its current hosts (R-STF-007). */
  readonly offering: { readonly termId: string; readonly hostIds: readonly string[] };
}

function parseEvent(raw: unknown): EventState {
  const e = asRecord(raw);
  const ok =
    e !== undefined &&
    STATUSES.includes(e['status'] as string) &&
    Array.isArray(e['hostIds']) &&
    e['hostIds'].every((h) => isId(h)) &&
    Number.isSafeInteger(e['version']);
  if (!ok) throw recordInvalid('event');
  return {
    status: e['status'] as EventStatus,
    startsAt: requireInstant(e['startsAt'], 'event start'),
    endsAt: requireInstant(e['endsAt'], 'event end'),
    hostIds: e['hostIds'] as string[],
    version: e['version'] as number,
    cancelling: e['cancelling'] === true,
  };
}

const pick = (doc: Record<string, unknown>, keys: string[]) =>
  Object.fromEntries(keys.map((k) => [k, doc[k]]));

async function required(
  tx: ReadOnlyTx,
  path: string,
  what: string,
): Promise<Record<string, unknown>> {
  const doc = asRecord(await tx.get<unknown>(path));
  if (doc === undefined) throw invalidInput(`The ${what} does not exist.`);
  return doc;
}

async function loadOffering(tx: ReadOnlyTx, path: string) {
  const doc = await required(tx, path, 'offering');
  const hosts = doc['hostIds'];
  const ok = isId(doc['termId']) && Array.isArray(hosts) && hosts.every((h) => isId(h));
  if (!ok) throw recordInvalid('offering');
  return { termId: doc['termId'] as string, hostIds: hosts as string[] };
}

async function loadOrg(tx: ReadOnlyTx, orgId: string, unitId: string) {
  const org = await required(tx, `orgs/${orgId}`, 'organization');
  const profile = await required(tx, `orgs/${orgId}/public/profile`, 'organization profile');
  const zone = profile['timezone'];
  if (typeof zone !== 'string') throw invalidInput('The organization time zone is not set.');
  viaRules(() => localDateKey(0, zone));
  const orgDoc = await required(tx, `orgs/${orgId}/policy/current`, 'organization hour policy');
  const unitDoc = await required(
    tx,
    `${unitPathOf(orgId, unitId)}/policies/current`,
    'unit policy',
  );
  const ceiling = org['hourCeilingMinutes'] as number | undefined;
  const flags = asRecord(await tx.get<unknown>(`orgs/${orgId}/flags/current`));
  if (
    flags !== undefined &&
    flags['surveysEnabled'] !== undefined &&
    typeof flags['surveysEnabled'] !== 'boolean'
  )
    throw recordInvalid('feature flags');
  return {
    timeZone: zone,
    ceilingMinutes: ceiling,
    orgPolicy: viaRules(() => validateOrgPolicy(pick(orgDoc, ORG_KEYS), ceiling)),
    unitPolicy: viaRules(() => validateUnitPolicy(pick(unitDoc, UNIT_KEYS))),
    surveysEnabled: flags?.['surveysEnabled'] === true,
  };
}

/**
 * Everything about one slot that is not about the person: the slot, who holds it, its event,
 * both policies, the time zone and the survey flag. All reads are by path, in the caller's
 * transaction. A stored record that is malformed, or whose copy disagrees with its path,
 * throws; nothing is defaulted.
 */
export async function loadEnv(tx: ReadOnlyTx, slotPath: string): Promise<Env> {
  const ref = parseSlotPath(slotPath);
  const eventPath = eventPathOf(ref);
  const slot = parseSlot(await tx.get<unknown>(slotPath));
  if (slot.unitId !== ref.unitId || slot.eventId !== ref.eventId) throw recordInvalid('slot');
  const assignment = parseAssignment(await tx.get<unknown>(assignmentPathOf(slotPath)));
  const eventRaw = await tx.get<unknown>(eventPath);
  if (eventRaw === undefined) throw invalidInput('This event does not exist.');
  const org = await loadOrg(tx, ref.orgId, ref.unitId);
  const offering = await loadOffering(
    tx,
    `${unitPathOf(ref.orgId, ref.unitId)}/offerings/${slot.offeringId}`,
  );
  return {
    offering,
    ref,
    slotPath,
    eventPath,
    unitPath: unitPathOf(ref.orgId, ref.unitId),
    slot,
    assignment,
    event: parseEvent(eventRaw),
    ...org,
  };
}

/** The person's side of a slot that does not need the ledger: membership and booking record. */
export interface BookingState {
  readonly pid: string;
  readonly personPath: string;
  readonly isMember: boolean;
  readonly bookingPath: string;
  readonly booking: BookingDoc;
}

export interface PersonState extends BookingState {
  readonly weekKey: string;
  readonly ledger: WeekLedger;
}

/** The booking record's term comes from the slot's offering (read by path). */
export function bookingPathFor(env: Env, pid: string): string {
  return bookingPathOf(env.ref.orgId, pid, env.offering.termId);
}

/** Membership and booking record. A missing record is refused: Import creates it. */
// @rule R-CLM-032
export async function loadBooking(tx: ReadOnlyTx, env: Env, pid: string): Promise<BookingState> {
  const m = asRecord(await tx.get<unknown>(membershipPathOf(env.ref.orgId, env.ref.unitId, pid)));
  const roles = m?.['roles'];
  const isMember = m?.['active'] === true && Array.isArray(roles) && roles.includes('worker');
  const bookingPath = bookingPathFor(env, pid);
  const raw = await tx.get<unknown>(bookingPath);
  if (raw === undefined)
    throw new BookingError('BOOKING_RECORD_MISSING', 'This worker has no booking record yet.');
  const personPath = personPathOf(env.ref.orgId, pid);
  return { pid, personPath, isMember, bookingPath, booking: parseBooking(raw) };
}

/** `loadBooking` plus the ledger view of the week the slot starts in (all units, T-30). */
export async function loadPerson(tx: BookingTx, env: Env, pid: string): Promise<PersonState> {
  const base = await loadBooking(tx, env, pid);
  const startsAt = requireInstant(env.slot.startsAt, 'slot start');
  const weekKey = viaRules(() =>
    weekKeyFor(startsAt, env.timeZone, env.orgPolicy.workweekStartDay),
  );
  return { ...base, weekKey, ledger: await ledgerView(tx, base.personPath, weekKey) };
}
