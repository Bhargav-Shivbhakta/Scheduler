/**
 * Proctoring wording for the notices the Notifications engine words generically. Each entry
 * replaces the engine's default sentence of the same kind and fills the same `{slots}`. The text
 * is Legal's, word for word (T2-009/010/011 spec pre-review I9-2; T2-010 round 4 re-check).
 */
// @rule R-NOT-043
// @rule R-NOT-044
export const PROCTORING_COPY: Readonly<Record<string, string>> = {
  removal_notice:
    'Your proctoring access in {unit} for {term} ended on {date}. Shifts released: {shifts}. If this is a mistake, contact your coordinator.',
  contest_overdue:
    "Your correction request was not decided by its due date. Your record is unchanged, and nothing is decided automatically. Your organization's administrators have been told. If you have questions, contact your coordinator. This is not a timesheet and does not replace any university process.",
  'shift_released.former':
    'Shift released: {course}, {day}, {time}. If this is a mistake, contact your coordinator.',
};
