import { randomUUID } from 'node:crypto';
import { getApps, initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { getMessaging } from 'firebase-admin/messaging';
import { defineSecret } from 'firebase-functions/params';
import {
  createEmailSender,
  createFcmPush,
  createJobIndex,
  createOutboxIndex,
  runInTransaction,
} from '@scheduler/platform-firebase';
import type { EmailProvider } from '@scheduler/platform-firebase';
import type { MailConfig } from '@scheduler/engine-notifications';
import type { NotificationsRuntime } from './notifications-handlers';
import {
  createDirectoryPort,
  createOrgSource,
  createRateLimiter,
  createRecipientPort,
} from './notifications-adapters';
import { realRuntime } from './wiring';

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
  };
}

/**
 * A port the real system cannot serve yet: every call fails closed with a fixed message, so a
 * job that needs it stops instead of guessing (eligibility, slot facts, alert candidates, feed).
 */
function notWired<T extends object>(name: string): T {
  return new Proxy({} as T, {
    get: () => () => Promise.reject(new Error(`NOT_WIRED: ${name}`)),
  });
}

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
    identity: realRuntime(),
    run: (fn) => runInTransaction(db, (tx) => fn(tx)),
    now: () => new Date(),
    newId: () => randomUUID().replaceAll('-', ''),
    log,
    config: mailConfig(),
    index: createOutboxIndex(db),
    jobs: createJobIndex(db),
    recipients: createRecipientPort(db),
    directory: createDirectoryPort(db),
    orgs: createOrgSource(db),
    limiter: createRateLimiter(() => Date.now()),
    push: createFcmPush(getMessaging()),
    email,
    facts: notWired('facts'),
    audience: notWired('audience'),
    alerts: notWired('alerts'),
    feed: notWired('feed'),
  };
}
