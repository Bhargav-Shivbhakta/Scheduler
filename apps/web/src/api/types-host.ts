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

/** The check-in window (T2-016 section 1). `confirmBy` is the exam's end plus 24 real hours. */
export interface HostWindow {
  readonly opensAt: string;
  readonly closesAt: string;
  readonly extended: boolean;
  readonly firstCodeShownAt?: string;
  readonly state: 'scheduled' | 'open' | 'closed' | 'not_run';
  readonly confirmBy: string;
}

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

export interface MarkRecord {
  readonly personId: string;
  readonly checkinPath: string;
  readonly confirmedAt: string;
  /** The record was already there; the first one is returned (a second tap). */
  readonly existing: boolean;
  /** Already checked in with their own code (the ISA got there first). */
  readonly byCode: boolean;
}

export type NotRunAnswer = 'present' | 'absent';

export interface EventInput {
  readonly kind: ExamKind;
  readonly startsAt: string;
  readonly endsAt: string;
  readonly locationIds: readonly string[];
  readonly inPerson: boolean;
  readonly requestedExtraSlots: number;
}

type Gone = Record<string, never>;

export interface HostContracts {
  'events.listHosted': {
    in: { unitPath?: string; from: string; to: string };
    out: { events: readonly HostEvent[] };
  };
  'offerings.listHosted': {
    in: Gone;
    out: { offerings: readonly HostOffering[]; units: readonly Unit[] };
  };
  'locations.list': { in: { unitPath: string }; out: { locations: readonly HostLocation[] } };
  'events.create': { in: EventInput & { offeringPath: string }; out: { event: HostEvent } };
  'events.update': {
    in: Partial<EventInput> & { eventPath: string; version: number };
    out: { event: HostEvent };
  };
  'events.cancel': {
    in: { eventPath: string; version: number; reasonCode: CancelReason };
    out: { cancelled: true };
  };
  'slots.hostSlots': {
    in: { eventPath: string };
    out: { open: number; assigned: number; checked_in: number };
  };
  'attendance.window': { in: { eventPath: string }; out: HostWindow & { serverNow: string } };
  'attendance.hostView': {
    in: { eventPath: string };
    out: { assignees: readonly Assignee[]; window: HostWindow; cancelled: boolean };
  };
  'attendance.code': {
    in: { eventPath: string; personId: string };
    out: { code: string; qr: string; validUntil: string };
  };
  'attendance.extend': { in: { eventPath: string }; out: { closesAt: string; extended: true } };
  'attendance.confirm': {
    in: { eventPath: string; personIds: readonly string[]; reasonCode: ConfirmReason };
    out: { records: readonly MarkRecord[] };
  };
  'attendance.unconfirm': { in: { checkinPath: string }; out: { undone: true } };
  'attendance.walkInSearch': {
    in: { eventPath: string; query: string };
    out: { results: readonly { personId: string; displayName: string }[] };
  };
  /** Exactly these four keys; the server refuses any other (RECORD_INVALID). No ID number exists. */
  'attendance.walkIn': {
    in: { eventPath: string; absentPersonId: string; walkInPersonId: string; attested: true };
    out: { walkInPath: string; state: 'pending_approval' };
  };
  'attendance.confirmNotRun': {
    in: { eventPath: string; answers: readonly { personId: string; answer: NotRunAnswer }[] };
    out: { recorded: number };
  };
}

export type HostCallableName = keyof HostContracts;
export type WorkerCallableName = Exclude<CallableName, HostCallableName>;
export type { ErrorCode };
