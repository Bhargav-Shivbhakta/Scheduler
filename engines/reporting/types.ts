/** Retention categories of what a summary shows (T-23); the summary itself is never stored. */
export const SUMMARY_CATEGORIES = ['hours', 'attendance'] as const;
export const REPORT_CATEGORIES = ['bookings'] as const;
export const HOURS_REPORT_CATEGORIES = ['hours'] as const;

export const MS_HOUR = 3_600_000;
/** A summary part becomes ready this long after it closes: a host may still confirm (R13-6). */
export const READY_DELAY_MS = 24 * MS_HOUR;
/** The signed link of an export lives at most this long (R13-5). */
export const LINK_MAX_MS = 15 * 60_000;
/** An export file is deleted after this long (R13-5). */
export const EXPORT_KEEP_MS = 24 * MS_HOUR;
/** A summary covers at most this many shifts; more is refused, never cut off. */
export const MAX_SHIFTS = 400;
/** One page of a unit report, and its ceiling. */
export const REPORT_PAGE_DEFAULT = 50;
export const REPORT_PAGE_MAX = 100;
/** A report range covers at most six months (T-60); longer is refused, never cut. */
export const MAX_RANGE_MS = 186 * 24 * MS_HOUR;

/** Organization settings Reporting reads (`orgs/{o}/policy/current`, `public/profile`). */
export interface ReportingPolicy {
  readonly payPeriod: 'calendar_month';
  /** Day of the next month by which a worker enters hours in the HR timesheet (P-51); default 1. */
  readonly timesheetDeadlineDay: number;
  /**
   * Day of the next month (end of that day) by which the approver signs the timesheets; default 5
   * (T-60). A month-end summary must be ready before it.
   */
  readonly approverDeadlineDay: number;
  /** Optional reminder to workers two days before month end; off unless the organization turns it on. */
  readonly monthEndReminder: boolean;
}

/** What period maths needs: the organization's zone and workweek start (ISO 1 to 7). */
export interface PeriodPolicy {
  readonly timeZone: string;
  readonly workweekStartDay: number;
}

/** One summary part: a workweek, cut where a month ends (P-50). Times are UTC; `endsAt` is exclusive. */
export interface PeriodPart {
  readonly weekKey: string;
  readonly monthKey: string;
  readonly startsAt: string;
  readonly endsAt: string;
  /** First and last local calendar day of the part (inclusive), in the organization's zone. */
  readonly startDate: string;
  readonly endDate: string;
  /** True when this part ends on the last day of its month. */
  readonly closesMonth: boolean;
}

export type ShiftStatus =
  | 'present'
  | 'missing'
  | 'pending'
  | 'contested'
  | 'corrected'
  | 'not_run'
  | 'substitute_pending'
  | 'substituted'
  | 'walk_in_not_approved';
export type ShiftMethod = 'code' | 'host' | 'admin_correction' | 'admin_confirm' | 'walk_in';
export type ConfirmerRole = 'host' | 'admin';

/**
 * One scheduled shift of one worker with its check-in record, in general words. The adapter that
 * reads Booking and Attendance builds it; Reporting never sees their stored documents.
 */
export interface ShiftFact {
  readonly personId: string;
  readonly eventId: string;
  readonly slotPath: string;
  readonly course: string;
  readonly title: string;
  readonly startsAt: number;
  readonly endsAt: number;
  readonly creditMinutes: number;
  readonly status: ShiftStatus;
  readonly method: ShiftMethod | null;
  readonly checkedInAt: number | null;
  readonly confirmedByRole: ConfirmerRole | null;
  /** Until when the record can still change (host confirmation, contest), or null. */
  readonly changeableUntil: number | null;
  /** When the record last changed after it was first settled, or null. */
  readonly changedAt: number | null;
  /** An opaque reference the worker's own screen uses to ask for a correction. */
  readonly contestRef: string | null;
  /**
   * When the worker's own code check-in came after the start (P-55), or null. Set only for a unit
   * admin's read of their own unit; the weekly summary shows it, no export or other report does.
   */
  readonly lateAt?: number | null;
}

/** The text that belongs to the use case (the pack supplies it; engines hold no product words). */
export interface ReportCopy {
  /** Row 1 of every CSV and the banner of every screen and report that shows minutes (R13-2). */
  readonly notice: string;
  /** Start of an export file name, before the unit and the week. */
  readonly filePrefix: string;
  /** One label per status; `corrected` holds `{role}` (R13-7). */
  readonly statusLabels: Readonly<Record<ShiftStatus, string>>;
  /** Holds `{date}`: shown on a row that can still change (R13-6). */
  readonly canChange: string;
  /** Holds `{date}`: shown on a row that changed after the summary was ready (R13-6). */
  readonly updated: string;
  /** Holds `{unit}`: labels every total (R13-8). */
  readonly inUnitOnly: string;
  /** Holds `{date}`. */
  readonly generated: string;
  /** Plain words for how a check-in was made (R13-7, L13-9). */
  readonly methodLabels: Readonly<Record<ShiftMethod, string>>;
  /** Plain words for who confirmed it; never a name. */
  readonly roleLabels: Readonly<Record<ConfirmerRole, string>>;
  /** Heading words of the subtotals; each holds `{month}` where it names the month (L13-5). */
  readonly totalLabels: {
    readonly part: string;
    readonly partCheckedIn: string;
    readonly monthSoFar: string;
    readonly monthSoFarCheckedIn: string;
    readonly monthAll: string;
    readonly monthAllCheckedIn: string;
  };
  /** Holds `{time}`: a check-in after the start, on the unit admin's summary row only (P-66 (2)). */
  readonly afterStart: string;
  /** A walk-in's own row that was not approved: points to the HR timesheet (L16-8, R-CHK-039). */
  readonly hrNote: string;
  /** Holds `{date}`: shown when a summary is read before it is ready (L13-6). */
  readonly notFinal: string;
}

export interface SummaryRow {
  readonly course: string;
  readonly title: string;
  readonly date: string;
  readonly scheduledStart: string;
  readonly scheduledEnd: string;
  readonly checkedInAt: string | null;
  /** Plain words (the pack's label), never the stored value. */
  readonly method: string | null;
  readonly confirmedBy: string | null;
  readonly status: ShiftStatus;
  readonly statusLabel: string;
  readonly minutes: number;
  readonly canChangeNote: string | null;
  readonly updatedNote: string | null;
  /** The unit admin's weekly summary only: "Checked in at {time}, after the event started". */
  readonly afterStart?: string;
  /** The unit admin's weekly summary only: the clock time of that check-in, plain text (R-API-047). */
  readonly lateAt?: string;
  /** Only on a walk-in's "Walk-in not approved" row: where the real record of the work is. */
  readonly hrNote?: string;
  /** Only on a worker's own summary: what the worker uses to ask for a correction. */
  readonly contestRef?: string;
}

export interface Subtotal {
  readonly shifts: number;
  /** Scheduled credit of every shift. */
  readonly scheduledMinutes: number;
  /** Scheduled credit of the shifts with a check-in on record. */
  readonly checkedInMinutes: number;
}

export interface PersonSummary {
  readonly personId: string;
  readonly displayName: string;
  readonly rows: readonly SummaryRow[];
  readonly part: Subtotal;
  readonly month: Subtotal & { readonly monthKey: string; readonly monthClosed: boolean };
  /** `in {unit} only`: no total here ever covers another unit (R13-8). */
  readonly totalsLabel: string;
  /** The headings of the four totals, in the copy's words (L13-5). */
  readonly totalHeadings: {
    readonly part: string;
    readonly partCheckedIn: string;
    readonly month: string;
    readonly monthCheckedIn: string;
  };
}

export interface WeeklySummary {
  readonly unitId: string;
  readonly weekKey: string;
  readonly monthKey: string;
  readonly startDate: string;
  readonly endDate: string;
  readonly notice: string;
  readonly generatedAt: string;
  readonly generatedLabel: string;
  readonly readyAt: string;
  /** "Not final" text when the summary is read before it is ready, else null (L13-6). */
  readonly banner: string | null;
  readonly people: readonly PersonSummary[];
}
