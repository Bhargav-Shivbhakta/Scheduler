import { onDocumentCreated } from 'firebase-functions/v2/firestore';
import { HttpsError, onCall, onRequest } from 'firebase-functions/v2/https';
import { onSchedule } from 'firebase-functions/v2/scheduler';
import {
  ALERTS_SCHEDULE,
  DEVICE_CLEANUP_SCHEDULE,
  SENDER_SCHEDULE,
  WEEKLY_SCHEDULE,
  alertsJob,
  calendarRotateToken,
  deviceCleanupJob,
  devicesRegister,
  devicesUnregister,
  icsRequest,
  notificationsCallableCode,
  notificationsConsumer,
  quietHoursUpdate,
  senderJob,
  weeklyJob,
} from './notifications-handlers';
import { EMAIL_API_KEY, realNotificationsRuntime } from './notifications-wiring';
import { apiCallableCode } from './api-errors';
import { guardWith } from './guard-with';
import { calendarRevoke, prefsGet, prefsUpdateAny } from './api-prefs';

/** Maps an engine error to an HttpsError; the message is a plain sentence, never an address. */
async function notify<T>(work: () => Promise<T>): Promise<T> {
  try {
    return await work();
  } catch (error) {
    const { code, message, appCode } = notificationsCallableCode(error);
    throw new HttpsError(code, message, { appCode });
  }
}

// Callables require App Check (R-SEC-016).
const options = { enforceAppCheck: true } as const;
const sends = { secrets: [EMAIL_API_KEY] };

export const prefs = {
  get: onCall(options, (req) =>
    guardWith(
      apiCallableCode,
      () => prefsGet(req.auth?.rawToken, req.data, realNotificationsRuntime()),
      'prefs-get',
    ),
  ),
  update: onCall(options, (req) =>
    notify(() => prefsUpdateAny(req.auth?.rawToken, req.data, realNotificationsRuntime())),
  ),
};

export const devices = {
  register: onCall(options, (req) =>
    notify(() => devicesRegister(req.auth?.rawToken, req.data, realNotificationsRuntime())),
  ),
  unregister: onCall(options, (req) =>
    notify(() => devicesUnregister(req.auth?.rawToken, req.data, realNotificationsRuntime())),
  ),
};

export const calendarFeedToken = {
  rotate: onCall(options, (req) =>
    notify(() => calendarRotateToken(req.auth?.rawToken, realNotificationsRuntime())),
  ),
  revoke: onCall(options, (req) =>
    notify(() => calendarRevoke(req.auth?.rawToken, req.data, realNotificationsRuntime())),
  ),
};

export const notificationSettings = {
  quietHours: onCall(options, (req) =>
    notify(() => quietHoursUpdate(req.auth?.rawToken, req.data, realNotificationsRuntime())),
  ),
};

/** Turns each new domain event into messages; retries on, and the consumer mark makes it idempotent. */
export const notificationsConsumerTrigger = onDocumentCreated(
  { document: 'orgs/{orgId}/domainEvents/{id}', retry: true },
  async (event) => {
    await notificationsConsumer(event.params.orgId, event.params.id, realNotificationsRuntime());
  },
);

export const outboxSender = onSchedule({ schedule: SENDER_SCHEDULE, ...sends }, async () => {
  await senderJob(realNotificationsRuntime());
});

export const unfilledAlerts = onSchedule(ALERTS_SCHEDULE, async () => {
  await alertsJob(realNotificationsRuntime());
});

export const deviceCleanup = onSchedule(DEVICE_CLEANUP_SCHEDULE, async () => {
  await deviceCleanupJob(realNotificationsRuntime());
});

export const weeklySummary = onSchedule(WEEKLY_SCHEDULE, async () => {
  await weeklyJob(realNotificationsRuntime());
});

/**
 * `/ics/{token}` through a Hosting rewrite. Only this app's own log line hides the token; the
 * platform's request log still records the raw path until the go-live rewrite (Legal L10-5), and
 * a calendar client cannot send the token any other way, so R-NOT-024 stays `designed`.
 */
export const ics = onRequest(async (req, res) => {
  const out = await icsRequest(req.path, realNotificationsRuntime());
  res.status(out.status).set(out.headers).send(out.body);
});
