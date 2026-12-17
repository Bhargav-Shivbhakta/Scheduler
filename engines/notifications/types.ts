import type { Channel, TemplateKind } from './templates';

export const NOTIFICATIONS_CATEGORY = 'notifications';

export const LEASE_MS = 60_000;
export const MAX_ATTEMPTS = 5;
export const BATCH_SIZE = 500;
export const FAN_OUT_PAGE = 200;
/** The whole fan-out is released this long after its last page was queued (R-NOT-026). */
export const RELEASE_DELAY_MS = 30_000;
export const MAX_DEVICES = 5;
/** Waits before the 2nd to 5th attempt: 1, 2, 4 and 8 minutes. */
export const BACKOFF_MINUTES: readonly number[] = [1, 2, 4, 8];

export type MessageStatus = 'queued' | 'sending' | 'sent' | 'suppressed' | 'failed' | 'cancelled';
export const OPEN_STATUSES: readonly MessageStatus[] = ['queued', 'sending'];

/** `orgs/{o}/outbox/{eventId}_{kind}_{recipientId}`. Times are UTC ISO strings. */
export interface OutboxDoc {
  readonly eventId: string;
  readonly kind: TemplateKind;
  readonly recipientId: string;
  readonly unitId: string;
  /** IDs and codes only; text is rendered at send time. */
  readonly data: Readonly<Record<string, string | number>>;
  /** The event start, when the message is about one shift (drives quiet-hours exceptions). */
  readonly startsAt: string | null;
  readonly channels: readonly Channel[];
  readonly delivered: readonly Channel[];
  readonly skipped: readonly Channel[];
  readonly status: MessageStatus;
  /** When the next delivery is due. While `sending` it equals `leaseUntil`. */
  readonly sendAfter: string;
  readonly leaseUntil: string | null;
  readonly attempts: number;
  /** The university address as it was when a notice to a former member was queued (30-day deletion). */
  readonly emailSnapshot?: string | null;
  /** Retention category, so the 30-day deletion finds it. */
  readonly category?: string;
  /** The fan-out job that must finish queuing before this message may be sent (fairness, L10-3b). */
  readonly gate?: string | null;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface QuietHours {
  /** Minutes after local midnight; the window may wrap midnight. */
  readonly startMinute: number;
  readonly endMinute: number;
}

/** `orgs/{o}/people/{p}/prefs/notifications`. */
export interface PrefsDoc {
  readonly push: boolean;
  readonly email: boolean;
  readonly quietHours: QuietHours | null;
  readonly mutedKinds: readonly TemplateKind[];
  readonly digest: 'weekly' | 'off';
  readonly updatedAt: string;
}

/** `orgs/{o}/notificationSettings/current`: the organization's quiet hours. */
export interface SettingsDoc {
  readonly quiet: QuietHours;
  readonly updatedAt: string;
}

/** The organization's default quiet hours, 22:00 to 07:00 local (Legal N10-3). */
export const DEFAULT_QUIET: QuietHours = { startMinute: 22 * 60, endMinute: 7 * 60 };
export const DEFAULT_PREFS: Omit<PrefsDoc, 'updatedAt'> = {
  push: true,
  email: true,
  quietHours: null,
  mutedKinds: [],
  digest: 'weekly',
};

/** The `unitId` of a message about a person's whole organization (the weekly summary). */
export const ORG_WIDE = 'org';
export const MAX_RECIPIENTS = 100;
export const MAX_JOBS_PER_RUN = 20;
export const MAX_PAGES_PER_JOB = 25;
