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
  // Access windows (P-49, T2-014): Legal's copy, review 2026-12-17 section 6.2, word for word.
  access_welcome:
    'Your ISA access for {unit} in {product} is open from {startDate} until 11:59 PM {TZ} on {endDate}. Sign in with your @sdsu.edu email. Read how {product} uses your information: {privacyLink}.',
  access_ending:
    'Your ISA access for {unit} ends at 11:59 PM {TZ} on {date}. Ask your department coordinator if you need longer. To keep a copy of your records, download them from My hours before then.',
  access_ending_admin:
    '{n} ISA accesses in {unit} end in the next 7 days. Open People to review them.',
  'access_ending_admin.one': '1 ISA access in {unit} ends in the next 7 days.',
  access_ended:
    "Your ISA access to {unit} in {product} ended at 11:59 PM {TZ} on {date}. Any shifts after that date were released. Your records are kept under SDSU's rules. To get a copy or ask for a correction, write to your department coordinator or {PRIVACY_CONTACT}.",
  access_endedEarly:
    'Your ISA access to {unit} now ends at 11:59 PM {TZ} on {date}. {shifts} and offered to other ISAs. Ask your department coordinator if you have questions.',
  'access_endedEarly.none':
    'Your ISA access to {unit} now ends at 11:59 PM {TZ} on {date}. Ask your department coordinator if you have questions.',
  'access_endedEarly.pending':
    'Your ISA access to {unit} now ends at 11:59 PM {TZ} on {date}. Any shifts after that date will be released and offered to other ISAs. Ask your department coordinator if you have questions.',
  access_extended: 'Your ISA access to {unit} now lasts until 11:59 PM {TZ} on {date}.',
  access_reopened:
    "Your ISA access to {unit} is open again until 11:59 PM {TZ} on {date}. Shifts that were released aren't given back, but you can claim open ones.",
  'shift_released.former':
    'Shift released: {course}, {day}, {time}. If this is a mistake, contact your coordinator.',
};
