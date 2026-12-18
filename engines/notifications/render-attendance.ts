/**
 * Check-in, walk-in and correction notices (T2-016). The engine holds only the fixed push and
 * email titles. The sentences with `{slots}` come from the use case's copy (`MailConfig.copy`),
 * word for word from Legal, so no use-case word is written here. A kind with no copy fails
 * closed rather than sending an empty body (R-CHK-046).
 */
export const ATTENDANCE_TITLES: Readonly<Record<string, readonly [string, string]>> = {
  checkin_open: ['Check-in is open', 'Open Scheduler to see it.'],
  checkin_not_run_host: ['Check-in did not run', 'Open Scheduler to confirm who was there.'],
  checkin_not_run_admin: ['Check-in did not run', 'Open Scheduler to see it.'],
  walkin_to_decide: ['A walk-in needs your decision', 'Open Scheduler to decide.'],
  walkin_refused_coordinator: ['A walk-in could not be recorded', 'Open Scheduler to see it.'],
  review_correction_over_limit: ['You have an item to review', 'Open Scheduler to review it.'],
};

/** Personal kinds of this change: content-free titles; the sentence is in the email body. */
export const ATTENDANCE_PERSONAL: ReadonlySet<string> = new Set([
  'late_cleared',
  'late_rejected',
  'walkin_original_absent',
  'walkin_pending_original',
  'walkin_covered_original',
  'walkin_amended_original',
  'walkin_confirm_needed',
  'walkin_unresolved_original',
  'walkin_approved',
  'walkin_declined',
  'walkin_expired',
  'correction_over_limit_worker',
]);

/** Every kind whose sentence has `{slots}` that the facts port fills. */
export const ATTENDANCE_SLOTTED: ReadonlySet<string> = new Set([
  ...Object.keys(ATTENDANCE_TITLES),
  ...ATTENDANCE_PERSONAL,
]);

/** The only push that names the event: Legal approved it (T2-014/015/016 pre-review 6.1). */
export const PUSH_COPY_KEYS: ReadonlySet<string> = new Set(['checkin_open']);
export const pushKey = (kind: string): string => `${kind}.push`;
