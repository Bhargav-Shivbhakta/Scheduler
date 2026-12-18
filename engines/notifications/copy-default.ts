import { ACCESS_COPY } from './access-copy';
/**
 * Fixed sentences with `{slots}`, word for word from Legal (T2-011 A-1, T2-009 I9-2). A use case
 * may replace one through `MailConfig.copy` (the use-case pack names its own kind of access).
 */
export const DEFAULT_COPY: Readonly<Record<string, string>> = {
  no_checkin_recorded:
    'No check-in was recorded for {what}. If you were there, ask your host to mark you present by {confirmBy}, or ask for a correction by {contestBy}. This is not a timesheet and does not replace any university process.',
  removal_notice:
    'Your access in {unit} for {term} ended on {date}. Shifts released: {shifts}. If this is a mistake, contact your coordinator.',
  // The two outcomes of a correction request, as Legal worded them (L10-12): "upheld" must never
  // be shown, because a worker reads it as "my request was upheld".
  'contest_decided.present':
    'Your correction request was decided: you are now recorded as present.',
  'contest_decided.upheld':
    'Your correction request was decided: the record stays as no check-in. This is not a timesheet and does not replace any university process.',
  // Sent when the decide-by time passes; nothing is ever decided automatically (Legal round 4).
  contest_overdue:
    "Your correction request was not decided by its due date. Your record is unchanged, and nothing is decided automatically. Your organization's administrators have been told. If you have questions, contact your coordinator. This is not a timesheet and does not replace any university process.",
  ...ACCESS_COPY,
  // A released shift named for a former member, who can no longer open the app (Legal L10-15).
  'shift_released.former':
    'Shift released: {course}, {day}, {time}. If this is a mistake, contact your coordinator.',
};
