/** Typed callable contracts, from the design pack's API table and error table. */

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
  'BUSY_RETRY',
  'SESSION_EXPIRED',
  'BOOKING_RECORD_MISSING',
  'SLOT_STATE',
] as const;
export type ErrorCode = (typeof ERROR_CODES)[number] | 'NETWORK' | 'UNKNOWN';

export const OVER_CAP_REASONS = [
  'no_grading_assigned',
  'grading_moved_to_other_week',
  'supervisor_reduced_grading',
  'other',
] as const;
export type OverCapReason = (typeof OVER_CAP_REASONS)[number];

export interface OpenExam {
  readonly eventPath: string;
  /** A slot of this exam that a survey hold may reserve; null when none can be held. */
  readonly holdSlotPath: string | null;
  readonly title: string;
  readonly startsAt: string;
  readonly endsAt: string;
  readonly room: string;
  readonly spotsLeft: number;
  readonly eligibility: { readonly ok: true } | { readonly ok: false; readonly reason: string };
}

export interface ListOpenResult {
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
  readonly room: string;
  readonly state: 'assigned' | 'checked_in' | 'held' | 'requested';
  /** From this time a drop counts as late. */
  readonly lateFrom: string;
  readonly holdUntil?: string;
  readonly request?: { readonly expiresAt: string; readonly approvable: boolean };
}

export interface HoursSummary {
  readonly weekStart: string;
  readonly allocatedMinutes: number;
  readonly proctoringMinutes: number;
  readonly limitMinutes: number;
}

export interface OverCapNumbers extends HoursSummary {
  readonly thisShiftMinutes: number;
  readonly newGradingMaxMinutes: number;
  readonly unitLabel: string;
  readonly expiresAt: string;
}

export interface OverCapConfirm {
  readonly reasonCode: OverCapReason;
  readonly otherCampusJob: 'yes' | 'no';
  readonly confirmedMaxGradingMinutes: number;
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
  optional: ['slotsOpen', 'slotReopened', 'examReminder', 'weeklySummary'],
  required: ['urgentStaffing', 'examChanged', 'overCapDecision', 'allocationChange'],
} as const;
export type PrefType = (typeof PREF_TYPES.optional)[number];
export interface Prefs {
  readonly muted: readonly PrefType[];
  readonly calendarFeedActive: boolean;
}

export interface Contracts {
  'slots.listOpen': { in: Record<string, never>; out: ListOpenResult };
  'slots.listMine': { in: Record<string, never>; out: { slots: readonly MySlot[] } };
  'slots.claim': {
    in: { eventPath: string; overCap?: OverCapConfirm };
    out: {
      slotPath: string;
      state: 'assigned' | 'requested';
      existing: boolean;
      expiresAt?: string;
    };
  };
  'slots.drop': { in: { slotPath: string }; out: { slotPath: string; late: boolean } };
  'slots.hold': { in: { slotPath: string }; out: { holdUntil: string } };
  'busy.list': { in: Record<string, never>; out: { blocks: readonly BusyBlock[] } };
  'busy.add': { in: BusyInput; out: { block: BusyBlock; overlapsHeldSlot: boolean } };
  'busy.remove': { in: { id: string }; out: { id: string } };
  'attendance.checkIn': {
    in: { eventPath: string; code: string };
    out: { checkedInAt: string };
  };
  'hours.mine': { in: Record<string, never>; out: HoursSummary };
  'prefs.get': { in: Record<string, never>; out: Prefs };
  'prefs.update': { in: { muted: readonly PrefType[] }; out: Prefs };
  'calendar.rotateToken': { in: Record<string, never>; out: { url: string } };
  'calendar.revoke': { in: Record<string, never>; out: { revoked: true } };
}
export type CallableName = keyof Contracts;
export type Input<K extends CallableName> = Contracts[K]['in'];
export type Output<K extends CallableName> = Contracts[K]['out'];
