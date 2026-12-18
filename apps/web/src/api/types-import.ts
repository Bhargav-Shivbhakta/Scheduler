/** Contracts of the file import screens: kinds, refusals, issues, fixes and the job's progress (T3-003). */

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
/** The commit's own counters (engine `CommitStats`): `next` is the step reached. */
export interface ImportCommitStats {
  readonly next: number;
  readonly added: number;
  readonly changed: number;
  readonly unchanged: number;
  readonly removed: number;
  readonly skipped: number;
  readonly unmatched: number;
}
/** What the server shows a unit admin about a job (T2-018 `imports.get`, L18-5): never a row, file reference or cell. */
export interface ImportStatus {
  readonly importId: string;
  readonly kind: ImportKind;
  readonly status:
    'staging' | 'review' | 'committing' | 'committed' | 'refused' | 'abandoned' | 'failed';
  readonly term: {
    readonly name: string;
    readonly startsOn: string;
    readonly endsOn: string;
  } | null;
  readonly counts: (ImportCounts & { readonly offerings?: number }) | null;
  readonly commit: ImportCommitStats | null;
  readonly issues: readonly ImportIssue[];
  readonly refusal: ImportRefusal | null;
  readonly createdAt: string;
  readonly destruction: { readonly at: string; readonly reason: string } | null;
}
