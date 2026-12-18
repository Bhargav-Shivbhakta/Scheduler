import type { Firestore } from 'firebase-admin/firestore';
import { ledgerView } from '@scheduler/engine-hours';
import { readOnlyHours } from '@scheduler/engine-booking';
import { parseEventPath } from '@scheduler/engine-notifications';
import type { FactsPort, StaffingFacts } from '@scheduler/engine-notifications';
import {
  CHECKIN_KINDS,
  NO_LEGAL,
  checkinSlots,
  privacyContactOf,
} from './notifications-facts-checkin';
import type { LegalSetting } from './notifications-facts-checkin';
import { confirmationStands } from './attendance-confirmation-stands';
import { runReadView } from '@scheduler/platform-firebase';
import { ACCESS_KINDS, accessSlots } from './notifications-access-facts';

type Data = Record<string, unknown> | undefined;
const read = async (db: Firestore, path: string): Promise<Data> =>
  (await db.doc(path).get()).data() as Data;
const str = (v: unknown, fallback: string): string =>
  typeof v === 'string' && v !== '' ? v : fallback;

/** `Wed, Mar 10` and `10:00 AM to 11:00 AM` in the organization's time zone. */
export function whenOf(startsAt: string, endsAt: string, timeZone: string) {
  const at = (iso: string, o: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat('en-US', { timeZone, ...o }).format(new Date(iso));
  const clock = { hour: 'numeric', minute: '2-digit' } as const;
  return {
    day: at(startsAt, { weekday: 'short', month: 'short', day: 'numeric' }),
    time: `${at(startsAt, clock)} to ${at(endsAt, clock)}`,
  };
}

/** The room's name, or a fixed phrase; never anything about a person. */
async function roomOf(db: Firestore, orgId: string, e: Data): Promise<string> {
  const ids = Array.isArray(e?.['locationIds']) ? (e['locationIds'] as unknown[]) : [];
  const first = ids[0];
  if (typeof first !== 'string') return 'to be announced';
  return str((await read(db, `orgs/${orgId}/locations/${first}`))?.['name'], 'to be announced');
}

async function openCount(db: Firestore, eventPath: string): Promise<number> {
  const snap = await db.collection(`${eventPath}/slots`).limit(501).get();
  if (snap.docs.length > 500) throw new Error('TOO_MANY_DOCUMENTS: slots');
  return snap.docs.filter((d) => (d.data() as { state?: unknown }).state === 'open').length;
}

async function staffing(db: Firestore, orgId: string, path: string, pid: string) {
  const ref = parseEventPath(path);
  if (ref.orgId !== orgId) return undefined;
  const event = await read(db, ref.path);
  const member = await read(db, `orgs/${orgId}/units/${ref.unitId}/memberships/${pid}`);
  if (event === undefined || event['status'] !== 'locked' || member?.['active'] !== true)
    return undefined;
  const needed = await openCount(db, ref.path);
  if (needed < 1) return undefined;
  const offering = await read(
    db,
    `orgs/${orgId}/units/${ref.unitId}/offerings/${event['offeringId']}`,
  );
  const zone = str((await read(db, `orgs/${orgId}/public/profile`))?.['timezone'], '');
  if (zone === '') throw new Error('RECORD_INVALID: organization time zone');
  const when = whenOf(String(event['startsAt']), String(event['endsAt']), zone);
  const facts: StaffingFacts = {
    course: `${str(offering?.['subject'], 'Course')} ${str(offering?.['catalog'], '')}`.trim(),
    kind: str(event['kind'], 'event'),
    ...when,
    room: await roomOf(db, orgId, event),
    needed,
  };
  return facts;
}

/** Allocated and work minutes of one week: numbers only, for the person's own email body. */
async function weekLines(db: Firestore, orgId: string, pid: string, weekKey: unknown) {
  const ledger = await runReadView(db, (r) =>
    ledgerView(readOnlyHours(r), `orgs/${orgId}/people/${pid}`, String(weekKey)),
  );
  return [
    `Week ${String(weekKey)}: ${ledger.allocatedMinutes} minutes allocated.`,
    `Week ${String(weekKey)}: ${ledger.workMinutes} minutes worked.`,
  ];
}

const WITH_WEEK = ['allocation_changed', 'weekly_summary'];

async function zoneOf(db: Firestore, orgId: string): Promise<string> {
  const zone = str((await read(db, `orgs/${orgId}/public/profile`))?.['timezone'], '');
  if (zone === '') throw new Error('RECORD_INVALID: organization time zone');
  return zone;
}

/** `Wed, Mar 10, 10:00 AM` in the organization's time zone; the stored time is UTC. */
const stamp = (iso: unknown, timeZone: string): string => {
  const d = new Date(String(iso));
  if (Number.isNaN(d.getTime())) throw new Error('RECORD_INVALID: time');
  const { day, time } = whenOf(d.toISOString(), d.toISOString(), timeZone);
  return `${day}, ${time.split(' to ')[0] as string}`;
};

/** The course, day and time of the event a path (event or slot) belongs to, in the org's zone. */
async function eventFacts(db: Firestore, orgId: string, path: unknown) {
  const ref = parseEventPath(String(path));
  const event = await read(db, ref.path);
  if (ref.orgId !== orgId || event === undefined) throw new Error('RECORD_INVALID: event');
  const offering = await read(
    db,
    `orgs/${orgId}/units/${ref.unitId}/offerings/${event['offeringId']}`,
  );
  const zone = await zoneOf(db, orgId);
  const course = `${str(offering?.['subject'], 'Course')} ${str(offering?.['catalog'], '')}`.trim();
  return { zone, course, ...whenOf(String(event['startsAt']), String(event['endsAt']), zone) };
}

/** The values of the shift line a former member reads (Legal L10-15): course, day and time. */
// @rule R-NOT-044
async function releasedShift(db: Firestore, orgId: string, data: Record<string, unknown>) {
  const { course, day, time } = await eventFacts(db, orgId, data['path']);
  return { course, day, time };
}

/** The values of the missing check-in sentence (Legal A-1), in the organization's time zone. */
async function noCheckinSlots(db: Firestore, orgId: string, data: Record<string, unknown>) {
  const { zone, course, day } = await eventFacts(db, orgId, data['path']);
  return {
    what: `${course}, ${day}`,
    confirmBy: stamp(data['confirmUntil'], zone),
    contestBy: stamp(data['contestUntil'], zone),
  };
}

/** `Wed, Mar 12, 10:00 AM` for each shift start, in the organization's zone; "None" for no shifts. */
// @rule R-NOT-045
function shiftDates(starts: unknown, zone: string): string {
  // Fail closed: an unreadable list is never shown as "None" (Legal L10-16).
  if (!Array.isArray(starts)) throw new Error('RECORD_INVALID: released shifts');
  const list = starts.map((t) => stamp(t, zone));
  return list.length === 0 ? 'None' : list.join('; ');
}

/**
 * The values of the removal sentence (Legal I9-2): unit, term, the day it ended and the shifts
 * released. The day is the removal instant shown in the organization's zone (L10-11); the shifts
 * come from Booking's `person.shiftsReleased` event, named by `source`.
 */
// @rule R-NOT-041
async function removalSlots(db: Firestore, orgId: string, data: Record<string, unknown>) {
  const unit = await read(db, `orgs/${orgId}/units/${String(data['unitId'])}`);
  const term = await read(db, `orgs/${orgId}/terms/${String(data['termId'])}`);
  const source = await read(db, `orgs/${orgId}/domainEvents/${String(data['source'])}`);
  const zone = await zoneOf(db, orgId);
  const { day } = whenOf(String(data['endedOn']), String(data['endedOn']), zone);
  if (source === undefined) throw new Error('RECORD_INVALID: removal source event');
  const payload = source['payload'] as { startsAt?: unknown } | undefined;
  return {
    unit: str(unit?.['name'], 'your unit'),
    term: str(term?.['name'], 'the current term'),
    date: day,
    shifts: shiftDates(payload?.startsAt, zone),
  };
}

/**
 * Slot facts for staffing text (R-ALR-009) and number-only lines for personal emails (Legal N10-1).
 * A staffing message about an event that is gone, not locked, full, or not in the recipient's unit
 * has no facts, so the sender suppresses it.
 */
export function createFactsPort(db: Firestore, legal: LegalSetting = NO_LEGAL): FactsPort {
  return {
    staffing: (orgId, path, pid) => staffing(db, orgId, path, pid),
    stands: (orgId, _kind, data, pid) => confirmationStands(db, orgId, data, pid),
    held: (_orgId, kind) =>
      Promise.resolve(kind === 'late_rejected' && privacyContactOf(legal) === undefined),
    personal: async (orgId, kind, data, pid) => {
      if (WITH_WEEK.includes(kind)) return weekLines(db, orgId, pid, data['weekKey']);
      return [];
    },
    slots: async (orgId, kind, data, pid) => {
      if (ACCESS_KINDS.includes(kind)) return accessSlots(db, orgId, kind, data, pid);
      if (kind === 'no_checkin_recorded') return noCheckinSlots(db, orgId, data);
      if (kind === 'removal_notice') return removalSlots(db, orgId, data);
      if (kind === 'shift_released') return releasedShift(db, orgId, data);
      if (CHECKIN_KINDS.has(kind)) return checkinSlots(db, orgId, kind, data, legal);
      throw new Error('RECORD_INVALID: notice kind');
    },
  };
}
