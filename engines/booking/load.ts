import {
  DEFAULT_ORG_POLICY,
  DEFAULT_UNIT_POLICY,
  localDateKey,
  validateOrgPolicy,
  validateUnitPolicy,
  weekKeyFor,
} from '../rules';
import type { OrgPolicy, UnitPolicy, WeekLedger } from '../rules';
import { ledgerView } from '../hours';
import { accessOf, answeredFor } from './access-of';
import { parseAssignment, parseBooking, parseSlot, parseSlotHold } from './docs';
import { withoutStale } from './overcap/booking-doc';
import { loadFlags } from './flags';
import { invalidInput, recordInvalid, viaRules, BookingError } from './errors';
import {
  assignmentPathOf,
  holdPathOf,
  bookingPathOf,
  eventPathOf,
  membershipPathOf,
  parseSlotPath,
  personPathOf,
  unitPathOf,
} from './paths';
import type { SlotRef } from './paths';
import type { BookingTx, ReadOnlyTx } from './ports';
import type { AssignmentDoc, BookingDoc, SlotDoc, SlotHoldDoc } from './types';
import { parseEvent } from './event-doc';
import type { EventState } from './event-doc';
import { asRecord, isId, requireInstant } from './validate';
export type { EventState };

const UNIT_KEYS = Object.keys(DEFAULT_UNIT_POLICY);
const ORG_KEYS = Object.keys(DEFAULT_ORG_POLICY);

export interface Env {
  readonly ref: SlotRef;
  readonly slotPath: string;
  readonly eventPath: string;
  readonly unitPath: string;
  readonly slot: SlotDoc;
  readonly assignment: AssignmentDoc;
  /** Set while a hold record exists (server-only); a lapsed one is overwritten by the next hold. */
  readonly hold: SlotHoldDoc | undefined;
  readonly event: EventState;
  readonly unitPolicy: UnitPolicy;
  readonly orgPolicy: OrgPolicy;
  readonly ceilingMinutes: number | undefined;
  readonly timeZone: string;
  readonly surveysEnabled: boolean;
  /** Over-limit requests are possible only when the university has switched them on (R-HRS-055). */
  readonly overCapEnabled: boolean;
  /** The slot's offering as it is now: its term and its current hosts (R-STF-007). */
  readonly offering: { readonly termId: string; readonly hostIds: readonly string[] };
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
  return {
    timeZone: zone,
    ceilingMinutes: ceiling,
    orgPolicy: viaRules(() => validateOrgPolicy(pick(orgDoc, ORG_KEYS), ceiling)),
    unitPolicy: viaRules(() => validateUnitPolicy(pick(unitDoc, UNIT_KEYS))),
    ...(await loadFlags(tx, orgId)),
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
  const hold = parseSlotHold(await tx.get<unknown>(holdPathOf(slotPath)));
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
    hold,
    event: parseEvent(eventRaw),
    ...org,
  };
}

/** The person's side of a slot that does not need the ledger: membership and booking record. */
export interface BookingState {
  readonly pid: string;
  readonly personPath: string;
  readonly isMember: boolean;
  /** The worker's access window in epoch ms (P-49); a non-member has none, and the member check refuses first. */
  readonly access: { readonly startsAt: number; readonly endsAt: number };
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

/**
 * Membership and booking record. A missing record is refused: Import creates it for a term
 * worker, and a temporary worker's own enrolment answer creates it (`ENROLLMENT_UNANSWERED`
 * until then, R-ACC-037).
 */
// @rule R-CLM-032
export async function loadBooking(
  tx: ReadOnlyTx,
  env: Env,
  pid: string,
  now: number,
): Promise<BookingState> {
  const m = asRecord(await tx.get<unknown>(membershipPathOf(env.ref.orgId, env.ref.unitId, pid)));
  const roles = m?.['roles'];
  const isMember = m?.['active'] === true && Array.isArray(roles) && roles.includes('worker');
  const { access, kind } = accessOf(m, isMember);
  const bookingPath = bookingPathFor(env, pid);
  const raw = await tx.get<unknown>(bookingPath);
  if (kind === 'temporary' && !(await answeredFor(tx, env, pid, raw !== undefined)))
    throw new BookingError(
      'ENROLLMENT_UNANSWERED',
      "Answer the course question first, so you're never offered a course you're taking.",
    );
  if (raw === undefined)
    throw new BookingError('BOOKING_RECORD_MISSING', 'This worker has no booking record yet.');
  const personPath = personPathOf(env.ref.orgId, pid);
  const booking = withoutStale(parseBooking(raw), now);
  return { pid, personPath, isMember, access, bookingPath, booking };
}

/** `loadBooking` plus the ledger view of the week the slot starts in (all units, T-30). */
export async function loadPerson(
  tx: BookingTx,
  env: Env,
  pid: string,
  now: number,
): Promise<PersonState> {
  const base = await loadBooking(tx, env, pid, now);
  const startsAt = requireInstant(env.slot.startsAt, 'slot start');
  const weekKey = viaRules(() =>
    weekKeyFor(startsAt, env.timeZone, env.orgPolicy.workweekStartDay),
  );
  return { ...base, weekKey, ledger: await ledgerView(tx, base.personPath, weekKey) };
}
