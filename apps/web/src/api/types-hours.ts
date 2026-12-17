/** Hours, department and over-20 request shapes. Re-exported from types.ts. */

/** A department (unit) the worker belongs to. */
export interface Unit {
  readonly id: string;
  readonly name: string;
}

/** Version of the over-20 confirmation wording (C-13). A wording change bumps it and needs Legal review. */
export const CONFIRMATION_TEXT_VERSION = 'worker-v1';

/**
 * The fixed reasons for asking for a correction. Mirrors Attendance's `CONTEST_REASONS`; a test
 * compares the two. Never free text, never an accommodation or health option (Legal C-10).
 */
export const CONTEST_REASONS = [
  'was_present',
  'host_did_not_confirm',
  'code_problem',
  'other',
] as const;
export type ContestReason = (typeof CONTEST_REASONS)[number];

export const OVER_CAP_REASONS = [
  'no_grading_assigned',
  'grading_moved_to_other_week',
  'supervisor_reduced_grading',
  'other',
] as const;
export type OverCapReason = (typeof OVER_CAP_REASONS)[number];

export interface HoursSummary {
  readonly weekStart: string;
  readonly allocatedMinutes: number;
  readonly proctoringMinutes: number;
  readonly limitMinutes: number;
}

/** One unit's share of this week's credit, visible only to the worker (R-HRS-044 for admins). */
export interface UnitHours {
  readonly unit: Unit;
  readonly allocatedMinutes: number;
  readonly proctoringMinutes: number;
}

/** The totals across units, plus each unit's part. */
export interface HoursByUnit extends HoursSummary {
  readonly units: readonly UnitHours[];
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
  /** The wording version the worker saw (C-13); the server refuses one it does not know. */
  readonly confirmationTextVersion: string;
}

/** One of the four weeks My hours can show: last week, this week and the next two (P-53). */
export interface WeekChoice {
  readonly weekKey: string;
  readonly weekStart: string;
}

/** `hours.mine`: the selected week's totals, its exact bounds in the organization's zone, and the choices. */
export interface HoursWeek extends HoursByUnit {
  readonly weekKey: string;
  readonly weekEnd: string;
  readonly weeks: readonly WeekChoice[];
  /** The organization's current week key; the screen selects it first. */
  readonly current: string;
}

/** One side of a change notice: when and where the exam is. */
export interface NoticeSide {
  readonly startsAt: string;
  readonly endsAt: string;
  readonly room: string;
}

export interface ChangeNotice {
  readonly courseCode: string;
  readonly title: string;
  readonly was: NoticeSide;
  readonly now: NoticeSide;
  /** True for a worker whose spot this change released (it was not a late drop). */
  readonly released: boolean;
}
