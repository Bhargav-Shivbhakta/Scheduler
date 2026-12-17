import { parseEventPath } from './paths';
import { removeAllDevices } from './devices';
import { personOf, text, toAdmins, toPerson } from './handlers';
import type { Handler } from './handlers';

/** The person who checked in, or whose check-in is missing, is told in neutral words (T-43). */
const personNotice =
  (kind: string): Handler =>
  (s) => {
    const path = text(s.p['path']);
    return toPerson(s, kind, { path }, path);
  };

/** Only a check-in a host recorded is told; the person's own check-in needs no message. */
const checkedIn: Handler = (s) =>
  s.p['method'] === 'host' ? personNotice('checkin_by_host')(s) : Promise.resolve();

/** The reminder goes to the unit's admins; it never names the person who contested. */
const decideBy: Handler = (s) => {
  const path = text(s.p['path']);
  return toAdmins(s, 'contest_decide_by', parseEventPath(path).unitId, {
    unitId: parseEventPath(path).unitId,
    path,
  });
};

/** A removed person's device records go with them (Legal N10-7). */
const personRemoved: Handler = (s) => {
  removeAllDevices(s.tx, s.orgId, personOf(s));
  return Promise.resolve();
};

/**
 * Attendance notices (decision T-43). The event names and payloads are this engine's assumption
 * until the Attendance engine lands: `attendance.checkedIn` `{path, personId, method}`,
 * `attendance.noShow` `{path, personId}`, `contest.decided` `{path, personId}` and
 * `contest.decideByReminder` `{path}`.
 */
export const ATTENDANCE_HANDLERS: Readonly<Record<string, Handler>> = {
  'attendance.checkedIn': checkedIn,
  'attendance.noShow': personNotice('no_checkin_recorded'),
  'contest.decided': personNotice('contest_decided'),
  'contest.decideByReminder': decideBy,
  'person.removed': personRemoved,
};
