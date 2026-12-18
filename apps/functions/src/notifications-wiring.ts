import { randomUUID } from 'node:crypto';
import { getApps, initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { getMessaging } from 'firebase-admin/messaging';
import { defineSecret } from 'firebase-functions/params';
import {
  createEmailSender,
  createDeviceIndex,
  createFcmPush,
  createJobIndex,
  createOutboxIndex,
  createOutboxRetentionIndex,
  runInTransaction,
} from '@scheduler/platform-firebase';
import type { EmailProvider } from '@scheduler/platform-firebase';
import type { MailConfig } from '@scheduler/engine-notifications';
import { createHoldPort } from './notifications-holds';
import type { NotificationsRuntime } from './notifications-handlers';
import {
  createDirectoryPort,
  createOrgSource,
  createRateLimiter,
  createRecipientPort,
} from './notifications-adapters';
import { ATTENDANCE_COPY, PROCTORING_COPY } from '@scheduler/pack-proctoring';
import { createAlertSource } from './notifications-alert-source';
import { createAudiencePort } from './notifications-audience';
import { createFactsPort } from './notifications-facts';
import type { LegalSetting } from './notifications-facts-checkin';
import { createFeedPort } from './notifications-feed';
import { realRuntime } from './wiring';
import { UNBOUND } from './pepper-bound';

/** The email provider key lives in Secret Manager and is bound to the functions that send. */
export const EMAIL_API_KEY: ReturnType<typeof defineSecret> = defineSecret('EMAIL_API_KEY');

const PROVIDERS: readonly string[] = ['resend', 'postmark'];

function setting(name: string): string {
  const value = process.env[name];
  if (value === undefined || value === '') throw new Error(`CONFIG_MISSING: ${name}`);
  return value;
}

/** Fixed sender data and links from the deployment environment; nothing is defaulted. */
export function mailConfig(): MailConfig {
  const base = setting('APP_BASE_URL');
  return {
    from: setting('MAIL_FROM'),
    replyTo: setting('MAIL_REPLY_TO'),
    baseUrl: base,
    privacyUrl: `${base}/privacy`,
    settingsUrl: `${base}/settings/notifications`,
    copy: { ...PROCTORING_COPY, ...ATTENDANCE_COPY },
  };
}

/** Stand-in contacts that mean "not set yet": the same list as `apps/web/src/legal-config.json`. */
export const PRIVACY_PLACEHOLDERS: readonly string[] = [
  'the Scheduler project team',
  'your department coordinator',
  'the privacy contact named in the privacy notice',
];

/** The privacy contact from the deployment environment (`PRIVACY_CONTACT`); unset is allowed, and fails closed. */
export const legalSetting = (): LegalSetting => ({
  privacyContact: process.env['PRIVACY_CONTACT'] ?? '',
  placeholders: PRIVACY_PLACEHOLDERS,
});

/** Structured line for Cloud Logging: fixed words and IDs only. */
const log = (message: string, detail: Readonly<Record<string, string | number>>): void =>
  console.log(JSON.stringify({ message, ...detail }));

export function realNotificationsRuntime(): NotificationsRuntime {
  if (getApps().length === 0) initializeApp();
  const db = getFirestore();
  const provider = setting('EMAIL_PROVIDER');
  if (!PROVIDERS.includes(provider)) throw new Error('CONFIG_INVALID: EMAIL_PROVIDER');
  const secrets = { get: () => Promise.resolve(EMAIL_API_KEY.value()) };
  const email = createEmailSender(
    { provider: provider as EmailProvider, secretName: 'EMAIL_API_KEY' },
    secrets,
    (url, init) => fetch(url, init),
  );
  return {
    identity: realRuntime(UNBOUND),
    run: (fn) => runInTransaction(db, (tx) => fn(tx)),
    now: () => new Date(),
    newId: () => randomUUID().replaceAll('-', ''),
    log,
    config: mailConfig(),
    index: createOutboxIndex(db),
    jobs: createJobIndex(db),
    devices: createDeviceIndex(db),
    retention: createOutboxRetentionIndex(db),
    holds: createHoldPort(db),
    recipients: createRecipientPort(db, () => new Date()),
    directory: createDirectoryPort(db),
    orgs: createOrgSource(db),
    limiter: createRateLimiter(() => Date.now()),
    push: createFcmPush(getMessaging()),
    email,
    facts: createFactsPort(db, legalSetting()),
    audience: createAudiencePort(db),
    alerts: createAlertSource(db),
    feed: createFeedPort(db, () => Date.now()),
  };
}
