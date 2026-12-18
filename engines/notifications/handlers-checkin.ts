import { cancelQueued } from './enqueue';
import { contested, withdraw } from './handlers-contest';
import { toAdmins, toHosts, toPerson, text, unitOf } from './handlers';
import type { Handler } from './handlers';
import { requireId } from './paths';

const eventOf = (s: Parameters<Handler>[0]): string => text(s.p['eventPath']);

/** Hosts hear that check-in opened for their event (R-CHK-046). */
// @rule R-CHK-032
const windowOpened: Handler = (s) => toHosts(s, 'checkin_open', eventOf(s));

/** Check-in did not run: hosts and unit admins hear it once; no worker is named (R-CHK-046). */
// @rule R-CHK-034
const notRun: Handler = async (s) => {
  const path = eventOf(s);
  await toHosts(s, 'checkin_not_run_host', path);
  await toAdmins(s, 'checkin_not_run_admin', unitOf(s, path), { unitId: unitOf(s, path), path });
};

/** The worker's lateness mark was cleared by the coordinator (R-CHK-041). */
// @rule R-CHK-041
const lateCleared: Handler = async (s) => {
  await toPerson(s, 'late_cleared', { path: eventOf(s) }, eventOf(s));
  await withdraw(s, unitOf(s, eventOf(s)));
};

/** The request was not upheld: the worker is told the outcome (34 CFR 99.20, M3, R-CHK-041). */
// @rule R-CHK-041
const lateRejected: Handler = async (s) => {
  await toPerson(s, 'late_rejected', { path: eventOf(s) }, eventOf(s));
  await withdraw(s, unitOf(s, eventOf(s)));
};

/**
 * An undone Mark present: its delayed notice is still queued, so it is cancelled and the person
 * is never told (R-CHK-036, R-CHK-047). The message ID is the confirmation ID.
 */
// @rule R-CHK-047
const confirmUndone: Handler = async (s) => {
  const eventId = requireId(s.p['confirmationId'], 'confirmation');
  const recipientIds = [requireId(s.p['personId'], 'person')];
  await cancelQueued(s.tx, s.orgId, { eventId, kinds: ['checkin_by_host'], recipientIds }, s.d);
};

/** Coordinators hear a correction put a week over the limit; the person hears it too (R-HRS-074). */
// @rule R-CHK-048
const overLimit: Handler = async (s) => {
  const unitId = unitOf(s);
  const path = text(s.p['slotPath']);
  await toAdmins(s, 'review_correction_over_limit', unitId, { unitId });
  await toPerson(
    s,
    'correction_over_limit_worker',
    { path, unitId, weekKey: text(s.p['weekKey']) },
    path,
  );
};

export const CHECKIN_HANDLERS: Readonly<Record<string, Handler>> = {
  'attendance.windowOpened': windowOpened,
  'attendance.notRun': notRun,
  'attendance.lateCleared': lateCleared,
  'attendance.lateContested': contested,
  'attendance.lateRejected': lateRejected,
  'attendance.confirmUndone': confirmUndone,
  'ledger.overLimitAfterCorrection': overLimit,
};
