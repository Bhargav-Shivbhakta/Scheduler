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

/**
 * The check-in, walk-in and correction notices of T2-016, word for word from Legal's pre-review
 * (docs/legal/reviews/2026-12-17-T2-014-015-016-spec-prereview.md, 6.1). `{productCap}` is the
 * product's descriptive name at the start of a sentence (Legal L13-4).
 */
// Legal's "wasn't decided in time" swap does not read as a sentence if dropped into the declined
// text, so the expired line puts the same words after the record (ruling, T-79; Legal to confirm).
// @rule R-CHK-046
// Until T2-015 builds the Needs attention list, no notice points to it (Legal M4, T-81).
export const ATTENDANCE_COPY: Readonly<Record<string, string>> = {
  'checkin_open.push': 'Check-in is open for {course} {eventKind}',
  checkin_open:
    'Check-in for {course} {eventKind} is open until {until}. ISAs check in with their own code. You can extend it once by 10 minutes.',
  checkin_not_run_host:
    "Check-in didn't run for {course} {eventKind}, so nobody is recorded as missing. Confirm who was there by {confirmBy}.",
  checkin_not_run_admin:
    "Check-in didn't run for {course} {eventKind} in {unit}. Nobody is recorded as missing. The professor can confirm until {confirmBy}; after that, you can confirm who was there.",
  late_rejected:
    "Your department coordinator reviewed your request about your check-in record for {course} {eventKind} on {date} and didn't change it. If you think it is still wrong, write to your department coordinator or {privacyContact} to ask for a review under SDSU's records rules.",
  walkin_original_absent:
    'Your department coordinator recorded that another ISA covered your shift for {course} {eventKind} on {date} and that you weren\'t there, so your record shows "No check-in recorded". If you were there, tell your department coordinator within 21 days. They can change your record.',
  late_cleared: 'Your check-in record for {course} {eventKind} on {date} was corrected.',
  walkin_pending_original:
    'Someone else was recorded at {course} {eventKind} on {date} in your place. Your department coordinator will decide what goes on your record. Your minutes stay counted until then.',
  walkin_covered_original:
    'Your shift for {course} {eventKind} on {date} was covered by another ISA. It is no longer on your record. Nothing else changes.',
  walkin_amended_original:
    "Your record for {course} {eventKind} on {date} now shows that another ISA covered your shift, not that you were missing. {productCap} isn't your timesheet: record the time you actually worked on your HR timesheet.",
  walkin_confirm_needed:
    "You were recorded as proctoring {course} {eventKind} on {date} in place of another ISA. Before your department coordinator can approve it, confirm in {product} that you aren't taking {course}. Do this by {decideBy}. Until it's approved, it isn't on your record in {product}. {productCap} isn't your timesheet: record the time you actually worked on your HR timesheet.",
  walkin_approved:
    'Your proctoring for {course} {eventKind} on {date} was approved and is on your record.',
  walkin_declined:
    "Your department coordinator didn't approve the record of you proctoring {course} {eventKind} on {date}, so it isn't on your record in {product}. {productCap} isn't your timesheet: record the time you actually worked on your HR timesheet, and talk to your coordinator if you have questions.",
  walkin_expired:
    "The record of you proctoring {course} {eventKind} on {date} wasn't decided in time by your department coordinator, so it isn't on your record in {product}. {productCap} isn't your timesheet: record the time you actually worked on your HR timesheet, and talk to your coordinator if you have questions.",
  walkin_unresolved_original:
    'Your record for {course} {eventKind} on {date} is waiting for your department coordinator to confirm. Nobody has recorded you as missing.',
  walkin_to_decide: 'A walk-in in {unit} needs your decision by {decideBy}.',
  walkin_refused_coordinator:
    "A walk-in in {unit} couldn't be recorded. Nothing has changed on anyone's record.",
  review_correction_over_limit:
    "Minutes were added back after a correction, and one ISA's week in {unit} is now over the weekly limit. The ISA has been told. Nothing else changes automatically.",
  correction_over_limit_worker:
    'Minutes for {course} {eventKind} were added back to your week of {week}. Your week in {product} is now over the weekly limit, and your coordinator has been told. Record the time you actually worked on your HR timesheet.',
};
