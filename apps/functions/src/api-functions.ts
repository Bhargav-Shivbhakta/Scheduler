import { onCall } from 'firebase-functions/v2/https';
import { apiCallableCode } from './api-errors';
import { busyList } from './api-busy';
import { hoursMine } from './api-hours';
import { noticesChange } from './api-notices';
import { realApiRuntimes } from './api-wiring';
import { busyAdd, busyRemove } from './calendar-handlers';
import { realCalendarRuntime } from './booking-wiring';
import { guardWith } from './guard-with';
import { calendarCallableCode } from './calendar-handlers';

const options = { enforceAppCheck: true } as const;
const api = <T>(work: () => Promise<T>) => guardWith(apiCallableCode, work);
const calendar = <T>(work: () => Promise<T>) => guardWith(calendarCallableCode, work);

/** Deployed names: busy-list, busy-add, busy-remove. */
export const busy = {
  list: onCall(options, (req) =>
    api(() => busyList(req.auth?.rawToken, req.data, realApiRuntimes())),
  ),
  add: onCall(options, (req) =>
    calendar(() => busyAdd(req.auth?.rawToken, req.data, realCalendarRuntime())),
  ),
  remove: onCall(options, (req) =>
    calendar(() => busyRemove(req.auth?.rawToken, req.data, realCalendarRuntime())),
  ),
};

/** Deployed name: hours-mine (P-53). */
export const hours = {
  mine: onCall(options, (req) =>
    api(() => hoursMine(req.auth?.rawToken, req.data, realApiRuntimes())),
  ),
};

/** Deployed name: notices-change (C7). */
export const notices = {
  change: onCall(options, (req) =>
    api(() => noticesChange(req.auth?.rawToken, req.data, realApiRuntimes())),
  ),
};
