/** Host (professor) callables of T3-002. The server parts are T2-016 and T2-017 (not merged). */
import type { ErrorCode } from './types-errors';
import type { Unit } from './types-hours';
import type { CallableName } from './types';

/** What a signed-in person may be. A person may hold both (a lecturer who is also an ISA). */
export type Role = 'worker' | 'host';

/** Fixed reasons for Mark present; the engine's list (`CONFIRM_REASONS`) in the same order. */
export const CONFIRM_REASONS = [
  'device_problem',
  'code_not_working',
  'no_device',
  'other',
] as const;
export type ConfirmReason = (typeof CONFIRM_REASONS)[number];

/** Fixed reasons for cancelling an exam; Calendar's `CANCEL_REASONS`. */
export const CANCEL_REASONS = [
  'schedule_change',
  'course_cancelled',
  'room_unavailable',
  'host_unavailable',
  'posted_in_error',
  'other',
] as const;
export type CancelReason = (typeof CANCEL_REASONS)[number];

export const EXAM_KINDS = ['midterm', 'final', 'quiz', 'other'] as const;
export type ExamKind = (typeof EXAM_KINDS)[number];

/** The exam's state for its hosts (S7). The server decides; `canEdit` follows from it. */
export type ExamState = 'posted' | 'locked' | 'checkin_open' | 'done' | 'cancelled';

/**
 * The check-in window as the server answers it (`attendance.window`, `hostView`, `listHosted`).
 * `confirmBy` is the exam's end plus 24 real hours; `scheduled` is before the window opens.
 */
export interface HostWindow {
  readonly opensAt: string;
  readonly closesAt: string;
  readonly extended: boolean;
  readonly firstCodeShownAt?: string;
  readonly state: 'scheduled' | 'open' | 'closed' | 'not_run';
  readonly confirmBy: string;
}

/** `attendance.window` and `attendance.extend`: the window and the server's clock. */
export type HostWindowRead = HostWindow & { readonly serverNow: string };

export interface HostLocation {
  readonly id: string;
  readonly building: string;
  readonly room: string;
  readonly mapUrl: string;
}

export interface HostEvent {
  readonly eventPath: string;
  readonly offeringPath: string;
  readonly title: string;
  readonly courseCode: string;
  readonly kind: ExamKind;
  readonly startsAt: string;
  readonly endsAt: string;
  readonly unit: Unit;
  readonly locations: readonly HostLocation[];
  readonly inPerson: boolean;
  readonly extraIsas: number;
  readonly state: ExamState;
  readonly canEdit: boolean;
  readonly version: number;
  readonly checkin: HostWindow;
  /** Slots filled and needed: "2 of 3 ISAs". Counts only (T-56). */
  readonly filled: number;
  readonly needed: number;
}

export interface HostOffering {
  readonly offeringPath: string;
  readonly courseCode: string;
  readonly title: string;
  readonly unit: Unit;
  /** The class meeting, to pre-fill the editor (weekday 1 = Monday; minutes from midnight). */
  readonly meeting: {
    readonly weekday: number;
    readonly startMinute: number;
    readonly endMinute: number;
    readonly room: string;
  };
}

export type AssigneeStatus =
  'assigned' | 'checked_in' | 'no_check_in' | 'not_run' | 'substitute_pending';

export interface Assignee {
  readonly personId: string;
  readonly displayName: string;
  readonly status: AssigneeStatus;
  readonly at?: string;
  /** Only for a check-in by the ISA's own code (P-55); never for Mark present or a walk-in. */
  readonly afterStart?: true;
  /** The record Undo points at; present while this host's own Mark present can still be undone. */
  readonly checkinPath?: string;
  readonly confirmedAt?: string;
}

/** What the screen needs about one Mark present, built from the server's row (`markRecordsOf`). */
export interface MarkRecord {
  readonly personId: string;
  readonly checkinPath: string;
  readonly confirmedAt: string;
  /** The record was already there; the first one is returned (a second tap). */
  readonly existing: boolean;
  /** Already checked in with their own code (the ISA got there first). */
  readonly byCode: boolean;
}

/** One row of the server's `attendance.confirm` answer (a bare array, one row per person). */
export interface ConfirmRow {
  readonly checkinPath: string;
  readonly status: string;
  readonly method: 'code' | 'host' | 'admin_confirm' | null;
  readonly at: string | null;
  readonly existing: boolean;
}

/** The host's answer for an ISA when check-in did not run: "Was here" or "Wasn't here". */
export type NotRunAnswer = 'present' | 'absent';
/** The server's outcomes; a host sends `present` or `not_here`, a coordinator `not_present`. */
export type NotRunOutcome = 'present' | 'not_here' | 'not_present';

/** The editor's values, in the shape the server reads them (`extraSlots`). */
export interface EventInput {
  readonly kind: ExamKind;
  readonly startsAt: string;
  readonly endsAt: string;
  readonly locationIds: readonly string[];
  readonly inPerson: boolean;
  readonly extraSlots: number;
}

/** What the server returns for create, update and cancel: the path and the stored exam. */
export interface EventWrite {
  readonly path: string;
  readonly event: { readonly version: number; readonly status: string };
}

export interface HostSlotRow {
  readonly slotPath: string;
  readonly state: 'open' | 'assigned' | 'checked_in';
}

type Gone = Record<string, never>;

export interface HostContracts {
  'events.listHosted': {
    in: { from: string; to: string; cursor?: string };
    out: { events: readonly HostEvent[]; nextCursor?: string | null };
  };
  'offerings.listHosted': {
    in: Gone;
    out: { offerings: readonly HostOffering[]; units: readonly Unit[] };
  };
  'locations.list': { in: { unitPath: string }; out: { locations: readonly HostLocation[] } };
  'events.create': {
    in: Partial<Pick<EventInput, 'startsAt' | 'endsAt' | 'locationIds'>> &
      Pick<EventInput, 'kind' | 'inPerson' | 'extraSlots'> & { offeringPath: string };
    out: EventWrite;
  };
  'events.update': {
    in: { eventPath: string; patch: Partial<EventInput>; version: number };
    out: EventWrite;
  };
  'events.cancel': {
    in: { eventPath: string; version: number; reason: CancelReason };
    out: EventWrite;
  };
  /** One row per slot that is open, assigned or checked in; no names. */
  'slots.hostSlots': { in: { eventPath: string }; out: readonly HostSlotRow[] };
  'attendance.window': { in: { eventPath: string }; out: HostWindowRead };
  'attendance.hostView': {
    in: { eventPath: string };
    out: { assignees: readonly Assignee[]; window: HostWindow; cancelled: boolean };
  };
  'attendance.code': {
    in: { eventPath: string; personId: string };
    out: { code: string; qr: string; validUntil: string };
  };
  'attendance.extend': { in: { eventPath: string }; out: HostWindowRead };
  'attendance.confirm': {
    in: { eventPath: string; personIds: readonly string[]; reasonCode: ConfirmReason };
    out: readonly ConfirmRow[];
  };
  'attendance.unconfirm': {
    in: { checkinPath: string };
    out: { checkinPath: string; undone: boolean };
  };
  'attendance.walkInCandidates': {
    in: { eventPath: string; query: string };
    out: readonly { personId: string; displayName: string }[];
  };
  /** Exactly these four keys; the server refuses any other (RECORD_INVALID). No ID number exists. */
  'attendance.requestSubstitute': {
    in: { eventPath: string; absentPersonId: string; walkInPersonId: string; attested: true };
    out: { substitutionPath: string };
  };
  /** One outcome per call. The server answers with nothing. */
  'attendance.confirmNotRun': {
    in: {
      eventPath: string;
      personIds: readonly string[];
      outcome: NotRunOutcome;
      reasonCode: ConfirmReason;
    };
    out: null;
  };
}

export type HostCallableName = keyof HostContracts;
/** Host reads the server does not have yet (T2-019); their function ids stay apart (R-UX-053). */
export type PendingHostCallableName =
  'events.listHosted' | 'offerings.listHosted' | 'locations.list' | 'attendance.hostView';
export type WorkerCallableName = Exclude<CallableName, HostCallableName>;
export type { ErrorCode };
