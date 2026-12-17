import {
  calendarFeed,
  consumeDomainEvent,
  isNotificationsError,
  registerDevice,
  runDeviceCleanup,
  unregisterDevice,
  redactFeedPath,
  rotateFeedToken,
  runFanOut,
  runSender,
  runUnfilledAlerts,
  runWeeklySummary,
  setOrgQuietHours,
  updatePrefs,
} from '@scheduler/engine-notifications';
import type {
  AlertSource,
  AudiencePort,
  Clock,
  DeviceIndex,
  DirectoryPort,
  EmailPort,
  FactsPort,
  FeedPort,
  JobIndex,
  Log,
  MailConfig,
  OrgSource,
  OutboxIndex,
  PrefsInput,
  PushPort,
  RateLimitPort,
  RecipientPort,
  TxRunner,
} from '@scheduler/engine-notifications';
import { resolveSessionChecked } from '@scheduler/engine-identity';
import type { Ctx } from '@scheduler/engine-identity';
import { callableCode } from './identity-handlers';
import type { Runtime } from './identity-handlers';

/** Cloud Scheduler schedules: the sender every minute (R-NOT-016), unfilled alerts every 15 (R-ALR-006). */
export const SENDER_SCHEDULE = 'every 1 minutes';
export const ALERTS_SCHEDULE = 'every 15 minutes';
/** Hourly; the job itself picks organizations where it is Monday 07:xx local time. */
export const WEEKLY_SCHEDULE = 'every 60 minutes';
/** Daily sweep of device records past their 60-day retention (Legal N10-7). */
export const DEVICE_CLEANUP_SCHEDULE = 'every 24 hours';

/** Everything the notification handlers need; the real one is built in `notifications-wiring.ts`. */
export interface NotificationsRuntime extends Clock {
  readonly identity: Runtime;
  readonly run: TxRunner;
  readonly log: Log;
  readonly config: MailConfig;
  readonly index: OutboxIndex;
  readonly jobs: JobIndex;
  readonly devices: DeviceIndex;
  readonly recipients: RecipientPort;
  readonly facts: FactsPort;
  readonly audience: AudiencePort;
  readonly directory: DirectoryPort;
  readonly alerts: AlertSource;
  readonly orgs: OrgSource;
  readonly feed: FeedPort;
  readonly limiter: RateLimitPort;
  readonly push: PushPort;
  readonly email: EmailPort;
}

const CODES = {
  INVALID_INPUT: 'invalid-argument',
  NOT_AUTHORIZED: 'permission-denied',
  RECORD_INVALID: 'internal',
  CONFLICT: 'aborted',
  NOT_FOUND: 'not-found',
} as const;

/** Maps an engine error to a callable error; messages are plain sentences. */
export function notificationsCallableCode(error: unknown) {
  if (!isNotificationsError(error)) return callableCode(error);
  const message =
    error.code === 'RECORD_INVALID' ? 'Something went wrong. Try again.' : error.message;
  return { code: CODES[error.code], message, appCode: error.code };
}

const session = (rawToken: unknown, rt: NotificationsRuntime): Promise<Ctx> =>
  rt.identity.transact((deps) => resolveSessionChecked(rawToken, deps));

/** Callable `prefs.update`: the caller sets their own preferences. */
export async function prefsUpdate(rawToken: unknown, data: unknown, rt: NotificationsRuntime) {
  const ctx = await session(rawToken, rt);
  return rt.run((tx) => updatePrefs(ctx, data as PrefsInput, tx, rt));
}

/** Callables `devices.register` and `devices.unregister`: the caller's own device token only. */
export async function devicesRegister(rawToken: unknown, data: unknown, rt: NotificationsRuntime) {
  const ctx = await session(rawToken, rt);
  return rt.run((tx) => registerDevice(ctx, data, tx, rt));
}

export async function devicesUnregister(
  rawToken: unknown,
  data: unknown,
  rt: NotificationsRuntime,
) {
  const ctx = await session(rawToken, rt);
  return rt.run((tx) => unregisterDevice(ctx, data, tx, rt));
}

/** The daily retention sweep; the log line holds a count only. */
export async function deviceCleanupJob(rt: NotificationsRuntime) {
  const removed = await runDeviceCleanup({ run: rt.run, devices: rt.devices, now: rt.now });
  rt.log('device cleanup', { removed });
  return removed;
}

/** Callable `calendar.rotateToken`: a new feed link; the old one stops working at once. */
export async function calendarRotateToken(rawToken: unknown, rt: NotificationsRuntime) {
  const ctx = await session(rawToken, rt);
  const { token } = await rt.run((tx) => rotateFeedToken(ctx, tx, rt));
  return { url: `${rt.config.baseUrl}/ics/${token}` };
}

/** Callable `settings.quietHours`: an organization admin sets the quiet hours everyone shares. */
export async function quietHoursUpdate(rawToken: unknown, data: unknown, rt: NotificationsRuntime) {
  const ctx = await session(rawToken, rt);
  return rt.run((tx) => setOrgQuietHours(ctx, data as never, tx, rt));
}

/** The outbox job: work off fan-outs into messages, then send what is due. */
export async function senderJob(rt: NotificationsRuntime) {
  const fan = await runFanOut({ ...rt, now: rt.now, newId: rt.newId });
  const sent = await runSender({ ...rt });
  return { fan, sent };
}

export const alertsJob = (rt: NotificationsRuntime) =>
  runUnfilledAlerts({ ...rt, source: rt.alerts, directory: rt.directory });

export const weeklyJob = (rt: NotificationsRuntime) => runWeeklySummary({ ...rt });

/** The Firestore trigger for each new domain event (retries on, as T-36 requires). */
export const notificationsConsumer = (orgId: string, id: string, rt: NotificationsRuntime) =>
  consumeDomainEvent({ ...rt }, orgId, id);

export interface HttpResult {
  readonly status: number;
  readonly headers: Readonly<Record<string, string>>;
  readonly body: string;
}

/**
 * `/ics/{token}`: the feed. The path is logged only with the token hidden (Legal N10-5); a
 * request with any other shape is the same empty 404.
 */
export async function icsRequest(path: string, rt: NotificationsRuntime): Promise<HttpResult> {
  rt.log('feed request', { path: redactFeedPath(path) });
  const token = path.startsWith('/ics/') ? path.slice('/ics/'.length) : undefined;
  return calendarFeed(token, { ...rt, feed: rt.feed, limiter: rt.limiter });
}
