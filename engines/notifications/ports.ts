import type { AuditTx } from '../audit';
import type { Audience } from './templates';

/**
 * Transaction-scoped document access (`FirestoreDocTx` in `platform/firebase` implements it).
 * Reads see committed data only: writes are buffered until commit, so a read never sees a write
 * of the same transaction, and a second write to one path is refused.
 */
export interface NotificationsTx extends AuditTx {
  set(path: string, data: object): void;
  delete(path: string): void;
}

/** The part of a transaction a message-queuing function needs: reads and buffered writes. */
export type QueueTx = Pick<NotificationsTx, 'get' | 'set' | 'delete'>;

/** Runs `fn` in one transaction (the composition root retries on contention). */
export type TxRunner = <T>(fn: (tx: NotificationsTx) => Promise<T>) => Promise<T>;

export interface Clock {
  readonly now: () => Date;
  readonly newId: () => string;
}

/** What a transaction function needs: the transaction, the clock and ID source. */
export interface NotifyDeps extends Clock {
  readonly tx: NotificationsTx;
}

/** Who a message goes to, as seen right now (Legal N10-2). Addresses never leave the sender. */
export interface Recipient {
  /** Active person who holds the role the template needs in the message's unit. */
  readonly member: boolean;
  /** The university address on record; null when there is none. */
  readonly email: string | null;
  readonly pushTokens: readonly string[];
}

export interface RecipientPort {
  resolve(orgId: string, pid: string, role: Audience, unitId: string): Promise<Recipient>;
}

/** Slot facts a staffing message may show (R-ALR-009). Never another person's name. */
export interface StaffingFacts {
  readonly course: string;
  readonly kind: string;
  readonly day: string;
  readonly time: string;
  readonly room: string;
  readonly needed: number;
}

export interface FactsPort {
  /** Undefined when the recipient may not see it or it no longer exists. */
  staffing(orgId: string, path: string, pid: string): Promise<StaffingFacts | undefined>;
  /** Number-only lines for the body of a personal-record email. */
  personal(
    orgId: string,
    kind: string,
    data: Readonly<Record<string, string | number>>,
    pid: string,
  ): Promise<readonly string[]>;
  /** False when the fact a notice reports no longer holds at send time (an undone Mark present). */
  stands(
    orgId: string,
    kind: string,
    data: Readonly<Record<string, string | number>>,
    pid: string,
  ): Promise<boolean>;
  /** True when the notice needs a deployment setting that is unset or a placeholder: it is held, never sent. */
  held(orgId: string, kind: string): Promise<boolean>;
  /** The values for the `{slots}` of a notice's fixed sentence (see `DEFAULT_COPY`). */
  slots(
    orgId: string,
    kind: string,
    data: Readonly<Record<string, string | number>>,
    pid: string,
  ): Promise<Readonly<Record<string, string>>>;
}

export interface PushRequest {
  readonly token: string;
  readonly title: string;
  readonly body: string;
  readonly link: string;
  readonly key: string;
}
export interface PushPort {
  send(req: PushRequest): Promise<'sent' | 'invalid_token'>;
}

export interface EmailRequest {
  readonly to: string;
  readonly from: string;
  readonly replyTo: string;
  readonly subject: string;
  readonly text: string;
  /** Idempotency key: the provider drops a repeat of the same key. */
  readonly key: string;
}
export interface EmailPort {
  send(req: EmailRequest): Promise<void>;
}

/** Fixed sender data and links (Legal N10-6, N10-8). No promotional content anywhere. */
export interface MailConfig {
  readonly from: string;
  readonly replyTo: string;
  readonly privacyUrl: string;
  readonly settingsUrl: string;
  readonly baseUrl: string;
  /** Use-case wording for a notice's sentence, with the same `{slots}` as `DEFAULT_COPY`. */
  readonly copy?: Readonly<Partial<Record<string, string>>>;
}

export interface MessageRef {
  readonly orgId: string;
  readonly id: string;
}

/** Collection-group look-ups; capped, oldest due first. */
export interface OutboxIndex {
  /** Messages `queued` or `sending` whose `sendAfter` is at or before `nowIso`. */
  listDue(nowIso: string, limit: number): Promise<readonly MessageRef[]>;
}
/** A device document found by the retention sweep. */
export interface DeviceRef {
  readonly orgId: string;
  readonly pid: string;
  readonly slot: string;
}
export interface DeviceIndex {
  /** Device documents whose `expiresAt` is at or before `nowIso`, oldest first, capped. */
  listExpired(nowIso: string, limit: number): Promise<readonly DeviceRef[]>;
}
export interface OutboxRetentionIndex {
  /** Sent, suppressed, failed or cancelled messages last changed at or before `cutoffIso`, oldest first. */
  listExpired(cutoffIso: string, limit: number): Promise<readonly MessageRef[]>;
}
export interface JobIndex {
  listOpen(limit: number): Promise<readonly MessageRef[]>;
}

export type { AudiencePage, AudiencePort } from './ports-audience';
export type { HoldPort, OutboxHold } from './ports-holds';

export interface DirectoryPort {
  hostsOf(orgId: string, eventPath: string): Promise<readonly string[]>;
  adminsOf(orgId: string, unitId: string): Promise<readonly string[]>;
  /** Start of the event (ISO, UTC), or null when it is unknown. Drives the quiet-hours exceptions. */
  startOf(orgId: string, eventPath: string): Promise<string | null>;
  /** The organization's active administrators, by ID only (at most 100; more fails closed). */
  orgAdminsOf(orgId: string): Promise<readonly string[]>;
  /** The university address on record, whatever the person's status; null when there is none. */
  emailOf(orgId: string, pid: string): Promise<string | null>;
}

/** A locked event that may need an unfilled-slot alert. */
export interface AlertCandidate {
  readonly path: string;
  readonly startsAt: string;
  readonly status: string;
  readonly unfilledSlots: number;
  readonly alertsSent: readonly number[];
  readonly alertHours: readonly number[];
}
export interface AlertSource {
  candidates(nowIso: string, limit: number): Promise<readonly AlertCandidate[]>;
}

export interface OrgInfo {
  readonly orgId: string;
  readonly timeZone: string;
}
export interface OrgSource {
  activeOrgs(): Promise<readonly OrgInfo[]>;
}

export interface FeedItem {
  readonly uid: string;
  readonly summary: string;
  readonly room: string;
  readonly startsAt: string;
  readonly endsAt: string;
}
export interface FeedPort {
  /** Own assignments only; `active` is false once the person holds no worker or host role. */
  ownAssignments(
    orgId: string,
    pid: string,
  ): Promise<{ readonly active: boolean; readonly items: readonly FeedItem[] }>;
}

export interface RateLimitPort {
  /** True while the key is under its limit; the key is a hash, never a raw token. */
  allow(key: string): Promise<boolean>;
}

/** Structured log line: fixed words and IDs only, never an address, token or text. */
export type Log = (message: string, detail: Readonly<Record<string, string | number>>) => void;
