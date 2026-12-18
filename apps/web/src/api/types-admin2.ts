import type { TrialContracts } from './types-trial';
/** Contracts of walk-ins, attention, members, access, imports, unit exams and testers (T3-003). */

/** The health check that raised the item (T2-015): H-13 check-in not run, H-14 attendance still unconfirmed after a walk-in was not approved, H-15 a correction request past its decide-by date, H-16 over the weekly limit after a correction (information), H-17 an over-20 request that no longer matches its exam, H-18 exams with no professor linked. */
export type AttentionKind = 'H-13' | 'H-14' | 'H-15' | 'H-16' | 'H-17' | 'H-18';
export interface AttentionItem {
  /** `orgs/{org}/units/{unit}/attention/{checkId}_{targetHash}` */
  readonly itemPath: string;
  readonly kind: AttentionKind;
  readonly targetPath: string;
  readonly createdAt: string;
  readonly lastSeenAt: string;
  readonly status: 'open' | 'resolved';
  /** Display names and the exam, so the coordinator can tell what the item is about. */
  readonly examTitle: string | null;
  readonly examStartsAt: string | null;
  readonly displayName: string | null;
}
export interface WalkInRow {
  /** `orgs/{org}/units/{unit}/substitutions/{eventId}_{slotId}` (T2-016). */
  readonly subPath: string;
  readonly examTitle: string;
  readonly absentName: string;
  readonly walkInName: string;
  readonly recordedAt: string;
  readonly dueAt: string;
  readonly state: 'pending' | 'declined';
  /** Set when the walk-in could not be recorded as eligible; only Decline is offered. */
  readonly notEligible: boolean;
}
export const WALKIN_DECLINE_REASONS = [
  'decline_not_verified',
  'decline_not_eligible',
  'decline_other',
] as const;
export type WalkInDeclineReason = (typeof WALKIN_DECLINE_REASONS)[number];

export interface Member {
  readonly membershipPath: string;
  readonly personId: string;
  readonly displayName: string;
  readonly role: 'worker' | 'host' | 'unit_admin';
  readonly kind: 'term' | 'temporary';
  readonly startsAt: string;
  readonly endsAt: string | null;
  readonly active: boolean;
  readonly version: number;
  /** Shifts from tomorrow on that an early end would release: this department's count only (T2-018, L18-1). */
  readonly futureShifts?: number;
  /** Who set the access window: a role and a display name, never an email or an ID (T2-018). */
  readonly setBy?: {
    readonly role: 'unit_admin' | 'org_admin' | 'system';
    readonly displayName: string;
  };
  /** For a person removed by an import this term: the term to reinstate them in (T-58). */
  readonly removedInTerm?: string;
}
export interface AccessChanged {
  readonly membershipPath: string;
  readonly personId: string;
  readonly version: number;
  readonly startsAt: string;
  readonly endsAt: string;
}
export const EXTEND_REASONS = [
  'more_work',
  'term_extended',
  'dates_changed',
  'correction',
] as const;
export const END_EARLY_REASONS = ['dates_changed', 'no_longer_needed', 'correction'] as const;

export type ImportKind = 'schedule' | 'enrollment' | 'roster';
/** The facts an import was refused for; nothing from the file was kept (engine refusal categories). */
export type ImportRefusal =
  'immigration' | 'student_id' | 'grades' | 'demographic' | 'academic_record' | 'student_level';
/** One fix, as `imports.fix` takes it: the engine's fix types with what each needs. */
export type ImportFix =
  | { readonly type: 'map_column'; readonly column: string; readonly field: string }
  | { readonly type: 'assign_instructor'; readonly email: string; readonly name?: string }
  | { readonly type: 'mark_no_events' | 'confirm_in_person' | 'skip_row' | 'accept' };
/** Column letter to field: only letters and field names go to the server, never the file's header text. */
export type ColumnMapping = Readonly<Record<string, string>>;
export interface ImportIssue {
  readonly id: string;
  readonly code: string;
  readonly severity: 'blocking' | 'review' | 'info';
  readonly row: number | null;
  readonly column: string | null;
  readonly status: 'open' | 'fixed' | 'accepted';
  readonly fixes: readonly string[];
}
export interface ImportCounts {
  readonly rows: number;
  readonly staged: number;
  /** People a roster commit would add (the typed confirmation above 20, I9-1). */
  readonly people?: number;
}
export interface ImportStatus {
  readonly importId: string;
  readonly status: 'review' | 'committing' | 'committed' | 'refused' | 'failed';
  readonly done: number;
  readonly total: number;
  readonly startedAt: string;
}
/** One exam of the department (T2-018): its state and head counts, never a worker's name. */
export interface ExamRow {
  readonly eventPath: string;
  readonly title: string;
  readonly startsAt: string;
  readonly endsAt: string;
  readonly state: 'draft' | 'locked' | 'frozen' | 'cancelled';
  readonly required: number;
  readonly filled: number;
}
/** The longest range `events.listUnit` answers, in days (T2-018). */
export const EVENTS_RANGE_DAYS = 120;
type Page<T, K extends string> = { readonly nextPage: number | null } & {
  readonly [P in K]: readonly T[];
};

export interface AdminContracts2 extends TrialContracts {
  /** T2-015: the unit's open items, 50 a page; an audited read. Items clear when the fault clears. */
  'health.attention': {
    in: { unitPath: string; page: number };
    out: Page<AttentionItem, 'items'>;
  };
  'walkIns.list': { in: { unitPath: string; page: number }; out: Page<WalkInRow, 'rows'> };
  /** T2-016's decision callable; the answer says what was decided and nothing else. */
  'attendance.decideSubstitution': {
    in: {
      subPath: string;
      decision: 'approve' | 'decline';
      /** Whether the original ISA is recorded as having no check-in; the server requires a boolean. */
      originalAbsent: boolean;
      reasonCode: 'approve_covered' | WalkInDeclineReason;
    };
    out: { subPath: string; state: 'approved' | 'declined' };
  };
  /** T2-018: 50 a page by cursor; this department's shift count only, no email, ID or hours. */
  'members.list': {
    in: { unitPath: string; cursor?: string; kind?: 'temporary' };
    out: { readonly members: readonly Member[]; readonly next: string | null };
  };
  'access.addTemporary': {
    in: {
      unitPath: string;
      email: string;
      startsOn: string;
      endsOn: string;
      gradingMinutesPerWeek: number;
      hrHireConfirmed: true;
    };
    out: { personId: string; membershipPath: string; version: number; created: boolean };
  };
  'access.extend': {
    in: { unitPath: string; personId: string; newEndsOn: string; reason: string; version: number };
    out: AccessChanged;
  };
  'access.endEarly': {
    in: { unitPath: string; personId: string; newEndsOn: string; reason: string; version: number };
    out: AccessChanged;
  };
  'imports.uploadUrl': {
    in: { unitPath: string; format: 'csv' | 'xlsx' };
    out: { fileRef: string; url: string; maxBytes: number; contentType: string };
  };
  'imports.start': {
    in: {
      unitPath: string;
      kind: ImportKind;
      fileRef: string;
      /** A faculty file with a schedule import, linking professors to their sections. */
      hostsFileRef?: string;
      termId: string;
      mapping?: ColumnMapping;
    };
    out: {
      importId: string;
      status: 'review' | 'refused';
      refusal: ImportRefusal | null;
      counts: ImportCounts;
      issues: number;
    };
  };
  'imports.get': { in: { jobPath: string }; out: ImportStatus };
  'imports.issues': {
    in: { unitPath: string; importId: string };
    out: {
      status: string;
      counts: ImportCounts;
      issues: readonly ImportIssue[];
      open: number;
      removals: number;
    };
  };
  'imports.fix': {
    in: { unitPath: string; importId: string; issueId: string; fix: ImportFix };
    out: { open: number };
  };
  'imports.previewHosts': {
    in: { unitPath: string; importId: string; cursor?: number };
    out: {
      hosts: readonly { email: string | null; name: string | null; sections: number }[];
      nextCursor: number | null;
    };
  };
  'imports.previewRemovals': {
    in: { unitPath: string; importId: string; cursor?: number };
    out: {
      count: number;
      needsSecondConfirmation: boolean;
      people: readonly { readonly personId: string; readonly displayName: string }[];
      nextCursor: number | null;
    };
  };
  'imports.commit': {
    in: {
      unitPath: string;
      importId: string;
      confirmRemovals?: number;
      confirmRemovalsAgain?: boolean;
      attestStudentEmployees?: boolean;
      confirmAdditions?: number;
    };
    out: { status: 'committed' | 'committing' };
  };
  'imports.reinstate': {
    in: { unitPath: string; termId: string; personId: string };
    out: { slotsRestored: false };
  };
  'events.listUnit': {
    in: { unitPath: string; from: string; to: string; cursor?: string };
    out: { events: readonly ExamRow[]; next: string | null };
  };
}
