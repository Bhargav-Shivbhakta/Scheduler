import { cancelQueued, enqueue } from './enqueue';
import { removeAllDevices } from './devices';
import { startFanOut } from './jobs';
import { sha256Hex } from './hash';
import { personOf, text, toPerson, unitOf } from './handlers';
import type { Handler, Scope } from './handlers';
import { invalidInput } from './errors';
import { feedPathOf, feedPointerPathOf, parseEventPath, requireId } from './paths';
import { MAX_RECIPIENTS } from './types';

const HOUR = 3_600_000;
const REMINDER_LEAD = 24 * HOUR;

/** The check-in record path: one contest has one record, so it keys the reminder. */
const pathOf = (s: Scope): string => text(s.p['path']);
/** The event path, which every attendance event carries beside the record path. */
const eventOf = (s: Scope): string => text(s.p['eventPath']);

/** Only a check-in a host recorded is told; the person's own check-in needs no message. */
const checkedIn: Handler = (s) =>
  s.p['method'] === 'host'
    ? toPerson(s, 'checkin_by_host', { path: eventOf(s) }, eventOf(s))
    : Promise.resolve();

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

/** One contest has one reminder ID, whatever its admins: the same ID is used to cancel it. */
const contestKey = (s: Scope): string =>
  `c_${sha256Hex(`${pathOf(s)}:${personOf(s)}`).slice(0, 24)}`;

/** A contest was opened: remind the unit's admins a day before the decide-by time, once. */
const contested: Handler = async (s) => {
  const decideBy = Date.parse(text(s.p['decideBy']));
  if (Number.isNaN(decideBy)) throw invalidInput('The decide-by time is not valid.');
  const unitId = parseEventPath(text(s.p['eventPath'])).unitId;
  const sendAfter = new Date(Math.max(s.d.now().getTime(), decideBy - REMINDER_LEAD));
  const admins = await s.d.directory.adminsOf(s.orgId, unitId);
  if (admins.length > MAX_RECIPIENTS) throw invalidInput('Too many recipients.');
  for (const recipientId of new Set(admins)) {
    const data = { unitId, path: parseEventPath(text(s.p['eventPath'])).path };
    const at = sendAfter.toISOString();
    const m = { eventId: contestKey(s), kind: 'contest_decide_by', recipientId, unitId, data };
    await enqueue(s.tx, s.orgId, { ...m, startsAt: null, sendAfter: at }, s.d);
  }
};

/** A correction decides the contest: the person hears the outcome and the reminder is withdrawn. */
const corrected: Handler = async (s) => {
  await toPerson(
    s,
    'contest_decided',
    { path: eventOf(s), outcome: text(s.p['outcome']) },
    eventOf(s),
  );
  const unitId = unitOf(s, eventOf(s));
  const recipientIds = await s.d.directory.adminsOf(s.orgId, unitId);
  const match = { eventId: contestKey(s), kinds: ['contest_decide_by'], recipientIds };
  if (recipientIds.length > 0) await cancelQueued(s.tx, s.orgId, match, s.d);
};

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
  'slot.reopened': slotReopened,
  'person.removed': personRemoved,
};
