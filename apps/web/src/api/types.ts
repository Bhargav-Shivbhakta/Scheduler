/** Typed callable contracts, from the design pack's API table and error table. */

import type {
  ContestReason,
  ChangeNotice,
  HoursWeek,
  OverCapConfirm,
  OverCapNumbers,
  Unit,
} from './types-hours';

import type { TrialContracts } from './types-trial';

export * from './types-hours';
export * from './types-trial';

export const ERROR_CODES = [
  'NOT_AUTHORIZED',
  'INVALID_INPUT',
  'VERSION_CONFLICT',
  'EVENT_LOCKED',
  'EVENT_NOT_LOCKED',
  'EVENT_STARTED',
  'EVENT_CHANGING',
  'SLOT_TAKEN',
  'NOT_ELIGIBLE',
  'NEEDS_HOUR_REASON',
  'NEEDS_OVER_CAP_REQUEST',
  'HOUR_CAP_HARD',
  'HOUR_CAP_SOFT',
  'OVER_CAP_TOO_LATE',
  'OVER_CAP_NOT_APPROVABLE',
  'REQUEST_ALREADY_PENDING',
  'REQUEST_EXPIRED',
  'REQUEST_NOT_PENDING',
  'NEEDS_WORKER_RECONFIRM',
  'HOLD_NOT_ALLOWED',
  'CODE_INVALID',
  'RATE_LIMITED',
  'EXPORT_TOO_LARGE',
  'BUSY_RETRY',
  'SESSION_EXPIRED',
  'BOOKING_RECORD_MISSING',
  'SLOT_STATE',
  'NOT_ENROLLED_CONFIRMATION_REQUIRED',
  'NOT_CONTESTABLE',
  'WINDOW_CLOSED',
  'TRIAL_NOTICE_REQUIRED',
  'MFA_REQUIRED',
  'NOT_TRIAL_ORG',
  'OWNER_ONLY_WORKER',
  'TRIAL_GATE_INCOMPLETE',
] as const;
export type ErrorCode = (typeof ERROR_CODES)[number] | 'NETWORK' | 'UNKNOWN';

/** From the organization's locations data, resolved by the server for each exam. */
export interface ExamLocation {
  readonly building: string;
  readonly room: string;
  readonly mapUrl: string;
}

export interface OpenExam {
  readonly eventPath: string;
  /** A slot of this exam that a survey hold may reserve; null when none can be held. */
  readonly holdSlotPath: string | null;
  readonly title: string;
  readonly startsAt: string;
  readonly endsAt: string;
  readonly unit: Unit;
  readonly courseCode: string;
  readonly location: ExamLocation;
  readonly spotsLeft: number;
  readonly eligibility: { readonly ok: true } | { readonly ok: false; readonly reason: string };
}

export interface ListOpenResult {
  /** The worker's own units, even those with nothing open. Never anyone else's. */
  readonly units: readonly Unit[];
  readonly exams: readonly OpenExam[];
  readonly surveysEnabled: boolean;
  readonly pendingSurveys: number;
}

export interface MySlot {
  readonly slotPath: string;
  readonly eventPath: string;
  readonly title: string;
  readonly startsAt: string;
  readonly endsAt: string;
  readonly courseCode: string;
  readonly location: ExamLocation;
  readonly state: 'assigned' | 'checked_in' | 'held' | 'requested' | 'no_checkin' | 'moved';
  /** From this time a drop counts as late. */
  readonly lateFrom: string;
  readonly holdUntil?: string;
  readonly request?: { readonly expiresAt: string; readonly approvable: boolean };
  /** The exam's time or room changed after the worker claimed it; the details above are the new ones. */
  readonly change?: {
    readonly what: 'time' | 'room' | 'both';
    readonly noticeUrl: string;
  };
  /** state `no_checkin`: the times by which a professor can mark the worker present or a correction can be asked for. */
  readonly noCheckin?: {
    readonly confirmBy: string;
    readonly contestBy: string;
    /** The check-in record the correction is about. */
    readonly checkinPath: string;
  };
  /** state `moved`: an admin move now takes the worker over the limit; keep (ask) or release. */
  readonly move?: { readonly decideBy: string; readonly numbers: OverCapNumbers };
}

/** How an earlier over-20 request ended; shown once on My slots. */
export interface RequestOutcome {
  readonly id: string;
  readonly kind: 'approved' | 'declined' | 'expired';
  readonly title: string;
  readonly maxMinutes?: number;
}

export type BusyInput =
  | { readonly kind: 'once'; readonly startsAt: string; readonly endsAt: string }
  | {
      readonly kind: 'weekly';
      readonly weekday: number;
      readonly startMinute: number;
      readonly endMinute: number;
    };
export type BusyBlock = BusyInput & { readonly id: string };

export const PREF_TYPES = {
  optional: ['slotsOpen', 'examReminder', 'weeklySummary'],
  required: [
    'examChanged',
    'shiftReleased',
    'overCapDecision',
    'allocationChange',
    'checkinRecords',
    'accessChange',
    'urgentStaffing',
    'slotReopened', // required for a worker, never a switch (LR12-2)
  ],
} as const;
export type PrefType = (typeof PREF_TYPES.optional)[number];
export interface Prefs {
  readonly muted: readonly PrefType[];
  readonly calendarFeedActive: boolean;
}

export interface Contracts extends TrialContracts {
  'slots.listOpen': { in: Record<string, never>; out: ListOpenResult };
  'slots.listMine': {
    in: Record<string, never>;
    out: { slots: readonly MySlot[]; outcomes: readonly RequestOutcome[] };
  };
  /** `slots.claim` is Booking's `claimAny`: the server picks the slot, the browser names the exam. */
  'slots.claim': {
    in: { eventPath: string; overCap?: OverCapConfirm; notEnrolledConfirmed?: true };
    out: {
      slotPath: string;
      state: 'assigned' | 'requested';
      existing: boolean;
      expiresAt?: string;
    };
  };
  'slots.drop': { in: { slotPath: string }; out: { slotPath: string; late: boolean } };
  /** Keep (with the over-20 confirmation) or release a shift an admin move put over the limit. */
  'slots.resolveMove': {
    in:
      | { slotPath: string; choice: 'release' }
      | { slotPath: string; choice: 'keep'; overCap: OverCapConfirm };
    out: { slotPath: string; state: 'released' | 'requested' };
  };
  'slots.hold': { in: { slotPath: string }; out: { holdUntil: string } };
  'busy.list': { in: Record<string, never>; out: { blocks: readonly BusyBlock[] } };
  'busy.add': { in: BusyInput; out: { block: BusyBlock; overlapsHeldSlot: boolean } };
  'busy.remove': { in: { id: string }; out: { id: string } };
  'attendance.checkIn': {
    in: { eventPath: string; code: string };
    /** `at` is null when the worker is not checked in (C3). `existing`: they already were. */
    out: { at: string | null; existing: boolean };
  };
  'attendance.contest': {
    in: { checkinPath: string; reason: ContestReason };
    out: { checkinPath: string; decideBy: string };
  };
  /** `weekKey` is one of the four weeks the server offers (P-53); none means this week. */
  'hours.mine': { in: { weekKey?: string }; out: HoursWeek };
  'prefs.get': { in: Record<string, never>; out: Prefs };
  'prefs.update': { in: { muted: readonly PrefType[] }; out: Prefs };
  'calendar.rotateToken': { in: Record<string, never>; out: { url: string } };
  /** The Notifications engine's device callable. Sent again on every start (Legal L10-9). */
  'devices.register': { in: { token: string }; out: { registered: true } };
  /** Called before sign-out so a shared phone stops receiving this person's notices. */
  'devices.unregister': { in: { token: string }; out: { unregistered: true } };
  /** What changed about one exam; only for its hosts and its assigned workers (C7). */
  'notices.change': { in: { eventPath: string }; out: ChangeNotice };
  /** The person's own records as a CSV behind a link of at most 15 minutes (R-API-008). */
  'reports.myRecords': {
    in: Record<string, never>;
    out: { url: string; fileName: string; expiresAt: string };
  };
  'calendar.revoke': { in: Record<string, never>; out: { revoked: true } };
}
export type CallableName = keyof Contracts;
export type Input<K extends CallableName> = Contracts[K]['in'];
export type Output<K extends CallableName> = Contracts[K]['out'];
