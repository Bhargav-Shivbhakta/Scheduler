# Legal copy review: T3-003 coordinator and admin screens, as built (2026-12-17)

Reviewer: Legal team (Claude Opus, fresh session). **This is not legal advice.** It spots issues
and prepares questions for a human lawyer (decision T-14).

## 1. Scope

Branch `phase3/t3-003-admin-screens` at `c54c896` (PR #23). I read code and copy only and ran no
checks or tests. Read: `CLAUDE.md` (privacy rules); `docs/tasks/T3-003-coordinator-admin-screens.md`
with "Legal required changes (folded)"; `docs/legal/reviews/2026-12-17-T3-002-003-spec-prereview.md`
(L3-n); `2026-12-17-T2-014-015-016-spec-prereview.md` (L14/L15/L16-n, §6); `2026-12-17-T2-014-access-windows.md`
(LB-n, §4.2); `2026-12-16-T2-008-overcap.md`; `T2-013-spec-prereview.md` (R13-n);
`docs/tasks/T2-017-trial-copy.md`; `docs/legal/drafts/privacy-notice.md`; decisions P-66, P-67,
P-68, T-72, T-77, T-85; `docs/tasks/T3-003-draft-copy.md`; `apps/web/src/strings.json`. Screens read:
`apps/web/src/screens/admin/*` (Summary, SummaryTable, summary-model, DecisionSheet, OverCapList,
WalkIns, Attention, Temporary, TempAdd, TempChange, TempFields, TermLimit, Roster, Testers,
TesterForms, UnitTotals, AdminMore, Exams, ImportIssues) and the payload types in
`apps/web/src/api/types-admin.ts` and `types-admin2.ts`. Law was not re-checked on the web today.

Risk: **H** High (blocks the merge), **M** Medium (*trial* = fix before any tester is invited;
otherwise before any org goes `active`), **L** Low.

## 2. Verdict

**No open High.** Four Mediums (two *trial*) and six Lows. The copy in section 7 replaces the
builder's text. Apply it word for word, and add the new keys to the copy tests.

## 3. Findings

| # | Risk | Area | Finding | Required change |
| --- | --- | --- | --- | --- |
| L3C-1 | **M** *trial* | Accessibility conformance claim (L3-17) | `legal.accessibilityText` says "Scheduler is built to meet WCAG 2.1 level AA". That claims conformance before any human audit with a screen reader (B-24, 28 CFR 35.200). The trial shows this page to real SDSU people. | Replace with the section 7 text. No screen, page or document claims conformance until the human audit is done. |
| L3C-2 | **M** *trial* | Declined walk-in wording (P-66 (3), L16-8) | "Worked, not approved" states as fact that the person worked, which the app does not know. Read next to "not approved", it also suggests the work is unapproved and so unpaid. That is the reading L16-8 rules out: under the FLSA (29 CFR 785.11–785.13) and California law, work an employer suffers or permits is work time. The row also gives the coordinator no next step. | Label `admin.walkin.workedNotApproved` and the new `admin.walkin.declinedNote` (section 7), shown on a declined row. The walk-in's own notice stays `walkin.declined` (L16 §6.1). |
| L3C-3 | **M** | Over-20 numbers on A2 (R13-8, T2-008 row 7, privacy notice §5 "Hours ledger") | `admin.overcap.numbers` shows `{total}` = `allocatedMinutes + proctoringMinutes`. `OverCapNumbers2` does not say whose numbers these are. If they are the worker's week across all departments, which is what the worker's `HoursSummary` holds, the coordinator learns the ISA's hours in other departments. The privacy notice says "each coordinator sees only their own department's numbers, plus a yes/no flag". The server does not send numbers yet (T-85), so today only the mock is affected. The trial is also safe because over-20 is off there (L3-10). | The contract for `overcap.list/get` states that `allocatedMinutes` and `proctoringMinutes` are **this unit's only**. Cross-department fit travels only as `approvable` (yes/no). A mock test asserts that no other unit's minutes or names are in the payload. The sentence becomes the section 7 text, with no "total". |
| L3C-4 | **M** | Needs-attention actions decide records blind (P-63, A-5, FERPA 34 CFR 99.20) | Each item shows only its kind and due date. "Mark reviewed", "Confirm not run" and "Correct the record" then resolve it in one tap, without showing which exam, which ISA or what the record says. "Correct the record" on a contest decides an education-record amendment request unseen. "Confirm not run" settles attendance for a whole exam with no per-ISA choice. All of this is mock-only today (`attention.*` is refused by the HTTP adapter, T-85 (5)). | Before `attention.*` is wired: (a) each item shows the exam, date and, for a one-person item, the ISA's display name; (b) the action **opens** the record, and the decision is made there: a contest with the fixed uphold/keep outcomes (T2-011), a not-run with Was here / Wasn't here per ISA (P-57); (c) a coordinator never gets an item about her own record (OC-17 analogue, A-5); (d) the button labels are those in section 7. Tagged tests. |
| L3C-5 | L | Walk-in method label | L16 §6.1 changed the label to "Walk-in, approved by department coordinator", and says this supersedes L3-16. The branch uses "…department admin" (mock and `admin-model.test.ts`). The spec also says the label lives in `packs/proctoring/reporting-copy.ts` with the pack-copy test, but it is not there. | Use the L16 text and add it to `reporting-copy.ts` and the pack-copy test. The L13-9 labels ("Corrected by department admin", "Department admin") are unchanged. |
| L3C-6 | L | 12-month strings under P-68 | `admin.temp.endRequired` and `errors.ACCESS_TOO_LONG` still say "12 months". They are never produced (T-85 (1)), but they are false if they ever are. | Delete `errors.ACCESS_TOO_LONG`. Replace `admin.temp.endRequired` (section 7). |
| L3C-7 | L | Plurals | `admin.temp.endsSoon` gives "Ends in 1 days". `admin.temp.endEarlyConfirm` gives "1 shifts … ", and with n = 0 it gives "0 shifts". | New keys in section 7, with tests for n = 0 and n = 1. |
| L3C-8 | L | Owner's role switch | `AdminMore` maps the platform owner's view to `admin.more.asOrg` ("Use the app as an organization admin"). Under P-67 the owner is never an org admin, so the label misstates the owner's role. | New key `admin.more.asOwner`. |
| L3C-9 | L | Small units in A12 (R13-4) | A department with 1 or 2 ISAs shows the org admin that person's own minutes. Not a trial issue: the trial has no org admin. | Before any org goes `active`: when `workers` is 1 or 2, show "Fewer than 3" for both cells. CTO to add a rule ID. Lawyer question 2. |
| L3C-10 | L | Draft banner in a trial org | `legal.draftBanner` ("Draft — not for use with real data") sits next to `trial.banner` in an org that holds real testers' data (L3-15 kept both). The two banners contradict each other. | CTO: in a `kind: 'trial'` org, show `trial.banner` only, or Legal words a trial variant. This is my own earlier rule (L3-15), now corrected. |

Not findings, for the record:
- A trial-org coordinator cannot reach over-20, CSV, uploads or temporary adds. The copy for each
  is the approved `*.trialOff` text.
- The lateness note is built as L3-8 and P-66 (2) require: plain text in the Notes cell, only when
  the method is the check-in code, never a column, count, sort or filter (`summary-model.ts`
  `lateNote`). The flag hangs on the method label text. A server field would be sturdier, but that
  is the verifier's call, not a legal one.
- `admin.import.issueGroup` labels only `EMAIL_DOMAIN` and `COLUMN_UNMAPPED`. Every other code
  shows "Other problem". That is a usability gap to fix before any upload in a live org. Uploads
  are off in the trial.

## 4. Rulings asked for

**(a) `legal.accessibilityText` and WCAG.** No. It must not claim conformance (L3C-1). The new
text says the work is in progress, that no human audit has been done yet, and how to get help
another way. `legal.a11y` on More is correct as built.

**(b) Temporary-proctor form under P-68.** The idea is right. The wording needs one change. After
LB-1 and T-77 (2), the ceiling is the last day of **the term that contains the start date**, not
"the current term": a start up to 90 days ahead can fall in the next term. Use the section 7 text
for `admin.temp.endsLimit` and `.endsLimitDate`. `useTermEnd` takes the session's `termEndsOn` and
may show the wrong date when the start falls in the next term. The server's `END_AFTER_TERM` date
then corrects it, which is acceptable. CTO to note it for T2-014's wiring. `admin.temp.hrAttest`
matches L14-1. `admin.temp.confirm` already states the 11:59 PM end in the org zone.

**(c) Weekly summary and CSV.** Approved. The notice (R13-2 (b)), status, method, accuracy and
subtotal labels match word for word, apart from the walk-in method label (L3C-5). Three column
names change so the table cannot be read as a timesheet: "Class" becomes "Exam", "Shift" becomes
"Scheduled time" and "Minutes" becomes "Scheduled minutes". The CSV sheet's handling notice and
acknowledgement match R13-5 (c). `admin.csv.ready` gains "Each download is logged." so the
coordinator knows the export is a disclosure record.

**(d) Coordinator-only "late" (P-66).** Approved as built. The text is
`admin.summary.afterStart` word for word. It shows only on the own unit's summary (the summary is
unit-scoped, and `own` gates it too), only for a code check-in, in neutral style, with nothing in
the CSV, Needs attention or any total. This holds only while P-30 is off, and lawyer question 4 of
the T3 pre-review (labour relations) is still open.

**(e) Needs attention wording to the coordinator.** The intro, kind labels, overdue line and empty
state are approved text and fit a coordinator: neutral, nothing implied about an ISA, nothing
"missed" or "absent". The action labels change (section 7). The behaviour must change before the
list is wired (L3C-4).

**(f) Hours or pay stated as certain, or the app as a timesheet.** Four strings did this, and all
four are replaced. `admin.overcap.numbers` said "would be at {total} this week". `admin.walkin.approved`
said "The hours moved". `admin.summary.minutesCol` said only "Minutes". "Worked, not approved" is
L3C-2. Everything else either says "scheduled" or carries the approved notice. The approved
`admin.csv.handling` mentions payroll only as the reason to share the file. That fits R13-2: the
coordinator compares the file with the HR timesheet, and the timesheet decides pay.

## 5. Data shown per role (task 4)

| Screen | Role | Shows | Ruling |
| --- | --- | --- | --- |
| A1/A2 Over-20 | Coordinator | ISA name, week, this shift's hours, reason label, other-job yes/no, numbers | Least access holds **only if** the numbers are this unit's (L3C-3). |
| A3 Summary | Coordinator | Own unit's ISAs, shifts, check-in, status, scheduled minutes, late note | Within R13-4/R13-8. |
| A5 Attention | Coordinator | Kind and due date | Too little to decide on (L3C-4), not too much. |
| A6 Walk-ins | Coordinator | Exam, the two ISAs' names, "Not eligible for this shift" with no reason | Within L3-5. No reason field in the payload (`WalkInRow`). |
| A7/A8 Temporary, Roster | Coordinator | Name, role, access dates, a count of future shifts | Within P-49. No email or ID. |
| A11 Testers | Platform owner, trial org only | Testers' names, emails, roles, agreement date | Within T2-017 §3 and the trial notice (operator access disclosed). |
| A12 Unit totals | Org admin | Head count and minutes per unit | Within R13-4. Small-unit gap L3C-9. |

No screen shows another department's records, student data, IDs, visa status, or a lateness count.

## 6. "Word for word" check (79 keys)

I checked all 79 against the spec's exact-copy section, L3 §4, L16 §6, LB §4.2, L14 §6.2, T2-017
trial copy and the R-EXM-044 copy (`errors.ENROLMENT_CONFIRMATION_REQUIRED`, Legal commit
`2c70a38`). Results:

- **Match exactly** (placeholder names aside): `errors.ALREADY_DECIDED`, `errors.IMPORT_IN_PROGRESS`,
  `legal.a11y` (`{privacyContact}` for `{PRIVACY_CONTACT}`, accepted), `trial.banner`,
  `trial.editorNote`, every `admin.overcap.declineReasons.*`, `.decided`, `.expired`, `.trialOff`,
  `admin.due.overdue` (`{date}` is filled with date and time, accepted), `admin.summary.afterStart`
  (withdrawn by L16-2, restored by the CEO in P-66 (2) and T-72), `csvTrialOff`/`csv.trialOff`,
  the status labels `present`/`missing`, `admin.csv.ack`, `.expired`, `admin.attention.intro` and
  all six kinds, `admin.walkin.body`, `.legend`, `.recordAs`, `.leave`, `.help`, the three decline
  reasons, `.notEligible`, `admin.temp.intro`, `.confirm`, `.endsSoon`, `admin.import.trialOff`,
  `.demo`, `.typeCount`, `.removeCount`, `.removeBody`, `.progress`, `.busy`,
  `admin.testers.header`, `.removeConfirm`, `admin.units.intro`, `errors.DATE_OUT_OF_RANGE` (the
  "Reopen" sentence of LB §4.2), the five `admin.errors.*` access sentences (LB §4.2, L14 §6.2) and
  `errors.ENROLMENT_CONFIRMATION_REQUIRED`.
- **Not from any approved text.** These are the builder's own short labels, wrongly listed as
  approved: `admin.title.uploads`, `admin.state.retry` (the spec does name "Try again"),
  `.unitPicker`, `.saving`, `admin.overcap.section`, `.reason.other`, `admin.summary.partOf`,
  `.checkedIn`, `admin.walkin.walkInLabel`, `admin.temp.endsOn`, `.reasonLegend`, both
  `.correction` reasons, `admin.roster.endCol`, `.role.worker`, `admin.import.title`,
  `.severity.review`, `.removalLine`, `.committing`, `admin.testers.unit`, `.roleNames.worker`,
  `.removeYes`, `admin.units.caption`, `.unitCol`. I reviewed them as drafts and approve them all
  as written.
- **Defect:** `admin.temp.endsSoon` needs its singular form (L3C-7).
- The draft list also holds approved text marked as drafts: `admin.summary.notice`,
  `admin.csv.handling`, `admin.coordinatorConfirmation`, `admin.otherJob`, `admin.tooLowCoordinator`,
  the status, method, accuracy and subtotal labels, `admin.import.rosterAttest`,
  `admin.temp.hrAttest`, `.endEarlyConfirm`, `.trialOff`, `.empty` (LB-7: "No temporary ISAs in
  {unit}." is correct and supersedes the spec's "proctors"), `admin.testers.notice`,
  `.removedName`, and the 6.2 error sentences. All match word for word, except the walk-in method
  label (L3C-5).

## 7. Copy rulings by screen (all 264 drafts)

Every draft not listed under "Changed" is **approved as written**.

**Navigation and shell.** All nine `nav.*` labels approved.

**Errors.** Approved: `ACCESS_TOO_LONG` (to be deleted, L3C-6), `DUPLICATE_MEMBER`,
`EMAIL_DOMAIN_NOT_ALLOWED`, `NOT_TRIAL_ORG`, `END_AFTER_TERM`, `ALREADY_A_WORKER`,
`ACCESS_END_UNSET`, `TRIAL_GATE_INCOMPLETE`, `REQUEST_NOT_FOUND`, `NOT_ACKNOWLEDGED`, `TOO_LARGE`,
`AGREEMENT_REQUIRED`, `DOMAINS_NOT_SET`, `BAD_FILE`, `TOO_MANY_ISSUES`, `TERM_OVERLAP`,
`GRADING_DEFAULT_INVALID`, `NOT_FOUND`, `WRONG_STATE`, `OPEN_ISSUES`, `REMOVALS_NOT_CONFIRMED`,
`SECOND_CONFIRMATION_REQUIRED`, `TOO_MANY_REMOVALS`, `ATTESTATION_REQUIRED`,
`ADDITIONS_NOT_CONFIRMED`. Changed: `OWNER_ONLY_WORKER`, `FILE_TOO_LARGE`, `TOO_MANY_ROWS`.

**Titles and states.** All approved except `admin.title.exams`, which changes because "unit" is an
engine word (CLAUDE.md).

**A1/A2 Over-20.** Approved: `empty`, `due`, `dueMin`, `open`, `sheetTitle`, `noNumbers`, the four
reason labels, `declineLegend`, `ownRequest`, `week`, `approve`, `decline`, `cancel`,
`approveDisabled`, `declineDisabled`, `decidedApprove`, `decidedDecline`, `kept`, and the approved
pack text. Changed: `numbers` (L3C-3), `minutes`.

**A3/A4 Summary and CSV.** Approved: `week`, `part`, `empty`, `csv`, `sorted`, `caption`,
`dateCol`, `statusCol`, `notes`, every approved label, and `csv.title`, `.make`, `.download`,
`.again`, `.close`, `.ackNeeded`. Changed: `course`, `shift`, `minutesCol`, `methodLabels.walkin`,
`csv.ready`.

**A5 Needs attention.** Approved: `empty`, `due`, `actions.over_cap`, `done`. Changed: four action
labels and `actions.walkin`.

**A6 Walk-ins.** Approved: `section`, `empty`, `due`, `approve`, `decline`, `declineLegend`,
`otherLabel`. Changed: `recordedBy`, `chooseOne`, `workedNotApproved`, `approved`. New:
`declinedNote`.

**A7 Temporary.** Approved: `empty`, `trialOff`, `add`, `startsOn`, `hrAttest`, `confirmButton`,
`endsToday`, `extend`, `endEarly`, `newEnd`, `term_extended`, `dates_changed` (both lists),
`no_longer_needed`, `endEarlyConfirm` (n ≥ 2), `range`, `ended`, `added`, `saved`, `needAttest`,
`cancel`, `unitless`, `caption`. Changed: `email`, `endsLimit`, `endsLimitDate`,
`extendReasons.more_work`, `endRequired`. New: `endsSoonOne`, `endEarlyConfirmOne`,
`endEarlyConfirmNone`.

**A8 Roster.** All approved.

**A9 Uploads.** All approved except `hostsTitle` ("Hosts" is an engine word) and `attestBox` (a
checkbox label must make sense on its own to a screen reader).

**A10 Exams.** Approved: `empty`, `caption`, the three columns, `open`, `editorNote`. Changed:
`frozen`.

**A11 Testers.** All approved except `gate` and `ownerNote`.

**A12 Units and More.** All approved. New: `admin.more.asOwner`.

### Final text: every changed or new key

| Key | Final text |
| --- | --- |
| `legal.accessibilityText` | We are working to make Scheduler meet WCAG 2.1 level AA on phones, tablets and computers. It has not yet had a full accessibility audit by a person using a screen reader, so some screens may still have barriers. If something is hard to use, tell {privacyContact}. Say which screen and what got in the way, and we will help you another way. Don't add any personal or health details. |
| `errors.OWNER_ONLY_WORKER` | The platform owner can take part only as an ISA. |
| `errors.FILE_TOO_LARGE` | That file is too large. Files can be up to 5 MB. |
| `errors.TOO_MANY_ROWS` | That file has too many rows. Files can have up to 20,000 rows. |
| `errors.ACCESS_TOO_LONG` | *(delete; P-68)* |
| `admin.temp.endRequired` | An end date is required, no later than the last day of the term. |
| `admin.title.exams` | Exams in this department |
| `admin.overcap.numbers` | In {unit} this week, {name} has {allocated} of grading allocated and {proctoring} of proctoring scheduled, including this shift. The weekly limit across all jobs is {limit}. |
| `admin.overcap.minutes` | This shift: {n} in this department |
| `admin.summary.course` | Exam |
| `admin.summary.shift` | Scheduled time |
| `admin.summary.minutesCol` | Scheduled minutes |
| `admin.summary.methodLabels.walkin` | Walk-in, approved by department coordinator |
| `admin.csv.ready` | Your link works for 15 minutes. Each download is logged. |
| `admin.attention.actions.checkin_review` | Review the record |
| `admin.attention.actions.mismatch` | Review the records |
| `admin.attention.actions.not_run` | Confirm who was there |
| `admin.attention.actions.contest` | Review the request |
| `admin.attention.actions.walkin` | Open walk-ins |
| `admin.walkin.recordedBy` | Recorded by the professor |
| `admin.walkin.chooseOne` | Choose what to record for the assigned ISA before you approve. |
| `admin.walkin.workedNotApproved` | Recorded as here, not approved |
| `admin.walkin.declinedNote` *(new)* | Not approved in {product}. {walkIn} is told to record the time they actually worked on their HR timesheet. Pay is decided through HR, not in {product}. Handle this case with HR. |
| `admin.walkin.approved` | Approved. The shift's scheduled minutes now count for {walkIn}. |
| `admin.temp.email` | SDSU email address |
| `admin.temp.endsLimit` | Access can end no later than the last day of the term that the start date is in. |
| `admin.temp.endsLimitDate` | Access can end no later than {date}, the last day of the term. |
| `admin.temp.extendReasons.more_work` | More exams to proctor |
| `admin.temp.endsSoonOne` *(new, n = 1)* | Ends in 1 day |
| `admin.temp.endEarlyConfirmOne` *(new, n = 1)* | End {name}'s access on {date}? 1 shift after that date will be released now and offered to other ISAs. {name} is told the new date, not the reason. |
| `admin.temp.endEarlyConfirmNone` *(new, n = 0)* | End {name}'s access on {date}? {name} has no shifts after that date. {name} is told the new date, not the reason. |
| `admin.import.hostsTitle` | Professors this file would link |
| `admin.import.attestBox` | I confirm the statement above about this file |
| `admin.exams.frozen` | Can't be changed: check-in has opened |
| `admin.testers.gate` | Trial setup checks |
| `admin.testers.ownerNote` | You can take part in the trial only as an ISA. |
| `admin.more.asOwner` *(new)* | Manage trial testers |

Notes for the builder:
- `admin.overcap.numbers` needs `{unit}`.
- `admin.walkin.approved` and `.declinedNote` need `{walkIn}` and `{product}`.
- If the product name later becomes a placeholder (P-62), `legal.accessibilityText` takes
  `{product}` in place of "Scheduler".
- Add every new key to the copy tests. The no-show word scan (L3-9) extends to them.

## 8. Questions for the human lawyer

1. Does a declined walk-in record that the coordinator "handles with HR" create an obligation on
   the department to tell HR (FLSA and Cal. Labor Code record-keeping)? Or is the walk-in's own
   timesheet entry enough?
2. What minimum cell size should apply to totals shown to org admins (L3C-9)? FERPA has no fixed
   number. Is 3 enough for SDSU?

## 9. Sources

34 CFR 99.3, 99.20, 99.31(a)(1); 28 CFR 35.200; WCAG 2.1; 29 CFR 785.11–785.13; as cited in the
earlier reviews. Not re-checked on the web today.
