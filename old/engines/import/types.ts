import type { Field } from './headers';

export type ImportKind = 'schedule' | 'enrollment' | 'roster' | 'hosts';
/** The kinds an admin can start. `hosts` is only the shape of the faculty file that goes with a schedule. */
export const IMPORT_KINDS: readonly ImportKind[] = ['schedule', 'enrollment', 'roster'];

/** A weekly class meeting in the organization's local time (T-17 shape, without `kind`). */
export interface Meeting {
  readonly isoWeekday: number;
  readonly startMinute: number;
  readonly endMinute: number;
}

/** One staged offering row. Faculty IDs are never kept: only the matched email (R-IMP-011). */
export interface CourseRow {
  readonly n: number;
  /** Natural key: term-independent text the offering ID is hashed from. */
  readonly key: string;
  readonly subject: string;
  readonly catalog: string;
  readonly classNbr: string;
  readonly section: string;
  readonly component: string;
  readonly instructorEmail: string | null;
  readonly instructorName: string | null;
  readonly meetings: readonly Meeting[];
  readonly noFixedTime: boolean;
  readonly room: string | null;
  readonly enrollment: number | null;
  readonly online: boolean;
  readonly noEvents: boolean;
  readonly confirmedInPerson: boolean;
  readonly skipped: boolean;
  readonly merged: boolean;
}

export interface RosterSection {
  readonly classNbr: string;
  readonly section: string;
  readonly meetings: readonly Meeting[];
  readonly noFixedTime: boolean;
}

/** One staged person of a roster (rows of the same email are grouped). */
export interface RosterPerson {
  readonly n: number;
  readonly emailLower: string;
  readonly displayName: string;
  readonly sections: readonly RosterSection[];
  readonly skipped: boolean;
}

export type Staged = CourseRow | RosterPerson;

export type Severity = 'blocking' | 'review' | 'info';
export type IssueStatus = 'open' | 'fixed' | 'accepted';
export type FixType =
  | 'map_column'
  | 'assign_instructor'
  | 'mark_no_events'
  | 'confirm_in_person'
  | 'skip_row'
  | 'accept';

export interface Issue {
  /** Stable within one job: `code:row:column`. */
  readonly id: string;
  readonly code: string;
  readonly severity: Severity;
  /** 1-based sheet row, or null for a whole-file issue. */
  readonly row: number | null;
  /** Index of the staged row the issue is about, or null. */
  readonly at: number | null;
  /** Column letters, never header text or cell values (R-IMP-011). */
  readonly column: string | null;
  readonly status: IssueStatus;
  readonly fixes: readonly FixType[];
}

export type Mapping = Readonly<Record<string, Field>>;

export type JobStatus =
  'staging' | 'review' | 'committing' | 'committed' | 'refused' | 'abandoned' | 'failed';

export interface Counts {
  readonly rows: number;
  readonly staged: number;
  readonly offerings: number;
  readonly merged: number;
  readonly people: number;
  readonly busyOnly: number;
}

export interface CommitStats {
  readonly next: number;
  readonly added: number;
  readonly changed: number;
  readonly unchanged: number;
  readonly removed: number;
  readonly skipped: number;
  readonly unmatched: number;
}

export interface JobDoc {
  readonly orgId: string;
  readonly unitId: string;
  readonly kind: ImportKind;
  readonly status: JobStatus;
  readonly termId: string;
  readonly term: {
    readonly name: string;
    readonly startsOn: string;
    readonly endsOn: string;
  } | null;
  readonly defaultGradingMinutesPerWeek: number | null;
  readonly fileRef: string | null;
  readonly mapping: Mapping;
  readonly chunks: number;
  readonly counts: Counts;
  readonly issues: readonly Issue[];
  readonly removalKeys: readonly string[];
  /** People on the term's previous roster (for the 10% confirmation threshold). */
  readonly previousRoster: number;
  /** People in a roster file who are not yet on this term's roster (for the add confirmation). */
  readonly additions: number;
  readonly commit: CommitStats;
  readonly refusal: string | null;
  readonly createdAt: string;
  /** Cleared (null) when the job reaches a final state, so the sweep never sees it again. */
  readonly expiresAt: string | null;
  /** The sweep skips this job until then: held, unreadable holds or a failed resume (T-61 (6)). */
  readonly deferredUntil: string;
  /** How many times the sweep deferred this job (sets the backoff). */
  readonly deferrals?: number;
  /** How many times the sweep resumed a stuck commit. */
  readonly resumes?: number;
  readonly updatedAt: string;
  readonly updatedBy: string;
}
