import type { BookedSlot } from '../types';

/** The life of one over-limit request (T2-008, P-40). `awaiting_worker` exists only for an admin move. */
export const REQUEST_STATES = [
  'awaiting_worker',
  'pending',
  'approved',
  'declined',
  'expired',
  'withdrawn',
  'voided',
] as const;
export type RequestState = (typeof REQUEST_STATES)[number];

/** Fixed reasons a worker gives (never free text, Legal T2-008 row 14); `event_moved` is the system's. */
export const REQUEST_REASONS = [
  'no_grading_assigned',
  'grading_moved_to_other_week',
  'supervisor_reduced_grading',
  'other',
  'event_moved',
] as const;
export type RequestReason = (typeof REQUEST_REASONS)[number];
export const WORKER_REASONS: readonly RequestReason[] = REQUEST_REASONS.filter(
  (r) => r !== 'event_moved',
);

/** Fixed codes a coordinator may give when declining; never performance (R-HRS-033). */
export const DECLINE_REASONS = ['hours_not_reducible', 'staffing', 'other'] as const;
export type DeclineReason = (typeof DECLINE_REASONS)[number];

/** Why a request was voided (R-HRS-058). */
export const VOID_REASONS = [
  'event_moved',
  'event_cancelled',
  'roster_removed',
  'switch_off',
] as const;
export type VoidReason = (typeof VOID_REASONS)[number];

export type RequestOrigin = 'claim' | 'event_moved';

export const REQUEST_HOURS_MS = 24 * 3_600_000;
export const MIN_LEAD_MS = 60 * 60_000;
export const MAX_PENDING_PAGE = 100;

/** `orgs/{o}/units/{u}/overcapRequests/{id}`: readable only through audited functions. */
export interface RequestDoc {
  readonly personId: string;
  readonly slotPath: string;
  readonly unitId: string;
  readonly eventId: string;
  readonly weekKey: string;
  /** Credit minutes of the slot the request is for. */
  readonly requestedMinutes: number;
  readonly origin: RequestOrigin;
  readonly reasonCode: RequestReason;
  readonly state: RequestState;
  /** True only after the worker's own call (R-HRS-052). */
  readonly workerConfirmed: boolean;
  /** The unit grading maximum the worker agreed to; null until they confirmed (R-HRS-056). */
  readonly confirmedMaxGradingMinutes: number | null;
  readonly confirmationTextVersion: string | null;
  /** The only fact kept about other jobs: a yes or no, asked of everyone. */
  readonly otherCampusJob: 'yes' | 'no' | null;
  readonly coordinatorConfirmed: boolean;
  readonly coordinatorTextVersion: string | null;
  readonly createdAt: string;
  readonly expiresAt: string;
  /** Halfway to expiry; the coordinator's reminder is sent once. */
  readonly reminderAt: string;
  readonly reminderSent: boolean;
  readonly decidedBy: string | null;
  readonly decidedAt: string | null;
  /** The decline or void reason code; null otherwise. */
  readonly endReason: DeclineReason | VoidReason | null;
  /** When it was approved (kept so a later report can list it, R-HRS-035). */
  readonly approvedAt: string | null;
  readonly version: number;
}

/** A request that holds or has held a slot, kept in the worker's booking record (T2-008 row 4). */
export interface PendingRef extends BookedSlot {
  readonly requestPath: string;
  readonly weekKey: string;
  /** Epoch ms; a reference past it reads as expired. */
  readonly expiresAt: number;
  readonly origin: RequestOrigin;
}

/** The public slot of a request hold ends like an ordinary hold does (2 minutes), so it looks like one. */
export const PUBLIC_HOLD_MS = 120_000;
