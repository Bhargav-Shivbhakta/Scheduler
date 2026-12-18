import { onCall } from 'firebase-functions/v2/https';
import { apiCallableCode } from './api-errors';
import { busyList } from './api-busy';
import { enrolmentConfirm, enrolmentStatus } from './api-enrolment';
import { hoursMine } from './api-hours';
import { noticesChange } from './api-notices';
import { realApiRuntimes } from './api-wiring';
import { busyAdd, busyRemove } from './calendar-handlers';
import { realCalendarRuntime } from './booking-wiring';
import { guardWith } from './guard-with';
import { calendarCallableCode } from './calendar-handlers';

const options = { enforceAppCheck: true } as const;
const api = <T>(name: string, work: () => Promise<T>) => guardWith(apiCallableCode, work, name);
const calendar = <T>(name: string, work: () => Promise<T>) =>
  guardWith(calendarCallableCode, work, name);

/** Deployed names: busy-list, busy-add, busy-remove. */
export const busy = {
  list: onCall(options, (req) =>
    api('busy-list', () => busyList(req.auth?.rawToken, req.data, realApiRuntimes())),
  ),
  add: onCall(options, (req) =>
    calendar('busy-add', () => busyAdd(req.auth?.rawToken, req.data, realCalendarRuntime())),
  ),
  remove: onCall(options, (req) =>
    calendar('busy-remove', () => busyRemove(req.auth?.rawToken, req.data, realCalendarRuntime())),
  ),
};

/** Deployed name: hours-mine (P-53). */
export const hours = {
  mine: onCall(options, (req) =>
    api('hours-mine', () => hoursMine(req.auth?.rawToken, req.data, realApiRuntimes())),
  ),
};

/** Deployed name: notices-change (C7). */
export const notices = {
  change: onCall(options, (req) =>
    api('notices-change', () => noticesChange(req.auth?.rawToken, req.data, realApiRuntimes())),
  ),
};

/** Deployed names: enrolment-confirm, enrolment-status (R-EXM-045, R-EXM-046). */
export const enrolment = {
  confirm: onCall(options, (req) =>
    api('enrolment-confirm', () =>
      enrolmentConfirm(req.auth?.rawToken, req.data, realApiRuntimes()),
    ),
  ),
  status: onCall(options, (req) =>
    api('enrolment-status', () => enrolmentStatus(req.auth?.rawToken, req.data, realApiRuntimes())),
  ),
};
