import { CHECKIN_HANDLERS } from './handlers-checkin';
import { WALKIN_HANDLERS } from './handlers-walkin';
import { removeAllDevices } from './devices';
import { startFanOut } from './jobs';
import { contested, corrected, withdraw } from './handlers-contest';
import { personOf, text, toPerson, unitOf } from './handlers';
import type { Handler, Scope } from './handlers';
import { invalidInput, recordInvalid } from './errors';
import { feedPathOf, feedPointerPathOf, parseEventPath, requireId } from './paths';

const NOTICE_DELAY_MS = 15_000;

/** The event path, which every attendance event carries beside the record path. */
const eventOf = (s: Scope): string => text(s.p['eventPath']);

/** Only a check-in a host recorded is told; the person's own check-in needs no message. */
// @rule R-CHK-047
const checkedIn: Handler = async (s) => {
  if (s.p['method'] !== 'host' && s.p['method'] !== 'admin_confirm') return;
  // Held until 15 seconds after the confirmation, and checked again when it is sent, so an
  // undone Mark present is never told, in whatever order the events are consumed (R-CHK-047).
  const id = s.p['confirmationId'];
  const at = Date.parse(String(s.p['confirmedAt']));
  const base = Number.isNaN(at) ? s.d.now().getTime() : at;
  const sendAfter = new Date(base + NOTICE_DELAY_MS).toISOString();
  const key = typeof id === 'string' ? id : s.eventId;
  const opts = { sendAfter, eventId: key };
  const data = { path: eventOf(s), confirmationId: key };
  await toPerson(s, 'checkin_by_host', data, eventOf(s), opts);
  // A host's confirmation makes any open contest moot: its reminders and escalation go (L10-13).
  await withdraw(s, unitOf(s, eventOf(s)));
};

/** No check-in recorded: the notice carries the two deadlines (host confirms, person contests). */
const noShow: Handler = (s) =>
  toPerson(
    s,
    'no_checkin_recorded',
    {
      path: eventOf(s),
      confirmUntil: text(s.p['confirmUntil']),
      contestUntil: text(s.p['contestUntil']),
    },
    eventOf(s),
  );

/** A re-offer for every open slot of a completed change: one job per event and version. */
const slotReopened: Handler = async (s) => {
  const ref = parseEventPath(text(s.p['path']));
  const version = s.p['version'];
  if (!Number.isSafeInteger(version)) throw invalidInput('The event version is not valid.');
  const startsAt = await s.d.directory.startOf(s.orgId, ref.path);
  const eventId = `${ref.eventId}_v${String(version)}`;
  const spec = { kind: 'slot_reopened' as const, eventId, unitId: ref.unitId, startsAt };
  const job = {
    ...spec,
    data: { path: ref.path },
    audience: 'eligible' as const,
    target: ref.path,
  };
  await startFanOut(s.tx, s.orgId, job, s.d);
};

/**
 * Booking announces the shifts it freed once a roster removal is done. The required removal notice
 * (Legal I9-2) is sent from it, so it names the real term and shifts; no membership event sends it
 * (a grant is never a removal, Legal L10-10). The shift times are read from this event at send time.
 */
// @rule R-NOT-045
const shiftsReleased: Handler = async (s) => {
  const starts = s.p['startsAt'];
  const readable = (t: unknown) => typeof t === 'string' && !Number.isNaN(Date.parse(t));
  // An unreadable list is never read as "no shifts": it is dead-lettered with an ops alert.
  if (!Array.isArray(starts) || !starts.every(readable))
    throw recordInvalid('The released shifts could not be read.');
  // The worker's access window ran out: the notice says so, in the use case's own words (P-49 (4)).
  // @rule R-NOT-051
  // A trial org sends none: its end is told by the one combined trial-end notice (Legal L17-14).
  if (s.p['reason'] === 'access_ended') {
    const org = await s.tx.get<{ kind?: unknown }>(`orgs/${s.orgId}`);
    if (org?.kind === 'trial') return;
    return toPerson(s, 'access_ended', { unitId: unitOf(s) });
  }
  return toPerson(s, 'removal_notice', {
    unitId: unitOf(s),
    endedOn: s.d.now().toISOString(),
    termId: text(s.p['termId']),
    source: s.eventId,
  });
};

/** A removed person's devices and calendar link go with them (Legal N10-7, L10-8). */
const personRemoved: Handler = async (s) => {
  const pid = personOf(s);
  removeAllDevices(s.tx, s.orgId, pid);
  const pointer = await s.tx.get<{ hash?: unknown }>(feedPointerPathOf(s.orgId, pid));
  if (pointer === undefined) return;
  s.tx.delete(feedPointerPathOf(s.orgId, pid));
  s.tx.delete(feedPathOf(s.orgId, requireId(pointer.hash, 'feed')));
};

/**
 * Attendance, contest and change notices (decision T-43, P-44, T-51). Payloads follow the
 * Attendance engine: `attendance.checkedIn {path, personId, method}`, `attendance.noShow {path,
 * personId, confirmUntil, contestUntil}`, `attendance.contested {path, eventPath, personId,
 * decideBy}`, `attendance.corrected {path, eventPath, personId, outcome}`.
 */
export const ATTENDANCE_HANDLERS: Readonly<Record<string, Handler>> = {
  'attendance.checkedIn': checkedIn,
  'attendance.noShow': noShow,
  'attendance.contested': contested,
  'attendance.corrected': corrected,
  ...CHECKIN_HANDLERS,
  ...WALKIN_HANDLERS,
  'slot.reopened': slotReopened,
  'person.removed': personRemoved,
  'person.shiftsReleased': shiftsReleased,
};
