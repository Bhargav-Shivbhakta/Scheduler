import type { TrialContracts } from './types-trial';
import type {
  ImportCounts,
  ImportFix,
  ImportIssue,
  ImportKind,
  ImportRefusal,
  ImportStatus,
  ColumnMapping,
} from './types-import';
export * from './types-import';
import type {
  AttentionItem,
  ExamRow,
  Member,
  AccessChanged,
  WalkInDeclineReason,
  WalkInRow,
} from './types-people';
export * from './types-people';
/** Contracts of walk-ins, attention, members, access, imports, unit exams and testers (T3-003). */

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
    /** The server answers with nothing; the screen reloads the list. */
    out: Record<string, never>;
  };
  /** T2-018: 50 a page by cursor; this department's shift count only, no email, ID or hours. */
  'members.list': {
    in: { unitPath: string; cursor?: string };
    out: { readonly members: readonly Member[]; readonly nextCursor: string | null };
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
    out: { events: readonly ExamRow[]; nextCursor: string | null };
  };
}
