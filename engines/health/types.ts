export const CHECK_IDS = [
  'H-01',
  'H-02',
  'H-03',
  'H-04',
  'H-05',
  'H-06',
  'H-07',
  'H-08',
  'H-09',
  'H-10',
  'H-11',
  'H-12',
  'H-13',
  'H-14',
  'H-15',
  'H-16',
  'H-17',
  'H-18',
  'H-19',
  'H-20',
  'H-21',
] as const;
export type CheckId = (typeof CHECK_IDS)[number];

/** A = fixes on its own, P = lists for a person, AP = both. */
export type CheckMode = 'A' | 'P' | 'AP';
/** Who a listed item is for: a unit's coordinators, the same with "information" wording, or ops. */
export type Audience = 'coordinator' | 'info' | 'ops';
/** The retention category of the record an item points to. There is no new category. */
export type ItemCategory = 'attendance' | 'hours' | 'bookings';

export interface CheckDef {
  readonly id: CheckId;
  readonly mode: CheckMode;
  /** Where a P item of this check goes. */
  readonly audience: Audience;
  /** True when the check deletes something, so an unreadable legal hold stops it (R-HLT-006). */
  readonly deletes: boolean;
}

/** One thing a person has to look at. It never holds a name, hours or free text. */
export interface Finding {
  readonly checkId: CheckId;
  /** Full path of the record the item points to. */
  readonly targetPath: string;
  readonly audience: Audience;
  /** Required for `coordinator` and `info` items: the unit whose coordinators see it. */
  readonly unitPath?: string;
  /** Person IDs the item is about; names are looked up at read time, never stored. */
  readonly subjectIds: readonly string[];
  readonly category: ItemCategory;
  /** Short display labels such as the course and event names; no person data. */
  readonly labels: Readonly<Record<string, string>>;
}

/** One automatic fix, recorded in the same transaction as the fix itself. */
export interface FixInput {
  readonly checkId: CheckId;
  readonly targetPath: string;
  readonly category: ItemCategory;
  /** Set when the fix changes a value of this person's own hours or attendance (R-HLT-010). */
  readonly personId?: string;
  readonly change?: { readonly before: string; readonly after: string };
}

export interface CheckReport {
  readonly state: 'ok' | 'failed' | 'not_wired' | 'skipped_holds' | 'pending';
  readonly checked: number;
  readonly fixed: number;
  readonly needsPerson: number;
  readonly skippedHeld: number;
  readonly failed: number;
  readonly truncated: boolean;
  /** Re-queue refused because the notice's own send-by time had passed (L15-5). */
  readonly expired: number;
}

export const EMPTY_REPORT: CheckReport = {
  state: 'pending',
  checked: 0,
  fixed: 0,
  needsPerson: 0,
  skippedHeld: 0,
  failed: 0,
  truncated: false,
  expired: 0,
};

export const ATTENTION_PAGE = 50;
export const MAX_OPEN_PER_UNIT = 500;
export const PAGE_SIZE = 100;
export const MAX_PAGES = 50;
export const RUN_LIMIT_MS = 50 * 60_000;
export const LEASE_MS = 20 * 60_000;
export const REPEAT_WINDOW_MS = 7 * 24 * 3_600_000;
export const OLD_ITEM_DAYS = 30;
