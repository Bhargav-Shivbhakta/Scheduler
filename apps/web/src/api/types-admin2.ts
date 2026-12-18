import type { TrialContracts } from './types-trial';
/** Contracts of walk-ins, attention, members, access, imports, unit exams and testers (T3-003). */

export type AttentionKind =
  'checkin_review' | 'over_cap' | 'not_run' | 'mismatch' | 'contest' | 'walkin';
export interface AttentionItem {
  readonly itemPath: string;
  readonly kind: AttentionKind;
  readonly dueAt: string | null;
}
export interface WalkInRow {
  readonly walkInPath: string;
  readonly examTitle: string;
  readonly absentName: string;
  readonly walkInName: string;
  readonly recordedAt: string;
  readonly dueAt: string;
  readonly state: 'pending' | 'declined';
  /** Set when the walk-in could not be recorded as eligible; only Decline is offered. */
  readonly notEligible: boolean;
  readonly version: number;
}
export const WALKIN_DECLINE_REASONS = [
  'decline_not_verified',
  'decline_not_eligible',
  'decline_other',
] as const;
export type WalkInDeclineReason = (typeof WALKIN_DECLINE_REASONS)[number];
export type AbsentOutcome = 'record_missing' | 'leave';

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
  /** Shifts from tomorrow on that an early end would release (assumed; T2-014 supplies it with the list). */
  readonly futureShifts?: number;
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

export type ImportKind = 'schedule' | 'enrollment' | 'roster' | 'hosts';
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
export interface ExamRow {
  readonly eventPath: string;
  readonly title: string;
  readonly startsAt: string;
  readonly endsAt: string;
  readonly canEdit: boolean;
}
type Page<T, K extends string> = { readonly nextPage: number | null } & {
  readonly [P in K]: readonly T[];
};

export interface AdminContracts2 extends TrialContracts {
  'attention.list': {
    in: { unitPath: string; page: number };
    out: Page<AttentionItem, 'items'>;
  };
  'attention.resolve': { in: { itemPath: string; action: string }; out: { itemPath: string } };
  'walkIns.list': { in: { unitPath: string; page: number }; out: Page<WalkInRow, 'rows'> };
  'walkIns.decide': {
    in: {
      walkInPath: string;
      decision: 'approve' | 'decline';
      absentOutcome: AbsentOutcome;
      reason?: WalkInDeclineReason;
      version: number;
    };
    out: { walkInPath: string; state: 'approved' | 'declined'; version: number };
  };
  'members.list': {
    in: { unitPath: string; page: number; kind?: 'temporary' };
    out: Page<Member, 'members'>;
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
    in: { unitPath: string; kind: ImportKind; fileRef: string; termId?: string };
    out: {
      importId: string;
      status: string;
      refusal: string | null;
      counts: ImportCounts;
      issues: number;
    };
  };
  'imports.get': { in: { importPath: string }; out: ImportStatus };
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
    in: { unitPath: string; importId: string; issueId: string; fix: string };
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
    in: { unitPath: string; from: string; to: string };
    out: { events: readonly ExamRow[] };
  };
}
