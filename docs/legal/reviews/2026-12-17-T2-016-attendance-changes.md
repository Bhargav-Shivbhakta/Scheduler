# Legal build review — T2-016 attendance changes (as built) — 2026-12-17

Reviewer: Legal team (Claude Opus, fresh session). **This is not legal advice.** It spots issues
and prepares questions for a human lawyer (decision T-14).

**Verdict: no High open. L16-1 is closed. May merge after the Opus verifier approves. M1 to M4
must be fixed before testers are invited (P-65).**

## 1. Scope

PR #20, branch `phase2/t2-016-attendance-changes` at `f98d4dd`, read in a fresh worktree. I
changed no code. I read the diff against `origin/main`: `engines/attendance` (window, check-in,
late, late contest, close-out, confirm-not-run, undo, walk-in search, request, decide, close,
expire), `engines/hours/exclusion.ts`, `engines/notifications` (walk-in, check-in and over-limit
handlers, titles), `engines/reporting` (summary, CSV path), `apps/functions` (summary source,
walk-in directory, notice slots), `packs/proctoring/copy.ts` and `reporting-copy.ts`,
`firestore.rules`, and the doc changes. I checked them against the pre-review
`2026-12-17-T2-014-015-016-spec-prereview.md` (L16-1 to L16-14, section 6), decisions P-30,
P-52, P-55 to P-57, P-59, P-66, T-72 and T-74, the spec and `docs/legal/labor-relations-packet.md`.
I did not run the tests. The verifier runs them. I did not re-check the law on the web today.

Risk levels are as in the pre-review: **H** blocks the merge. **M** *trial* must be fixed before
testers are invited. **L** is low.

## 2. Checks the CTO asked for

| Check | Result |
| --- | --- |
| **L16-1 (High): the walk-in refusal reason is in the audit entry only** | **Closed.** `walk-in-request.ts` `refuse()` writes the reason only to the `attendance.walkInRefused` audit entry. The event payload is `{eventPath}` only, and the event catalog allows only that field. The host gets `WALKIN_NOT_ELIGIBLE` with a generic message and no `details`. The coordinator notice `walkin_refused_coordinator` carries `{unitId, path}` only. A refusal when the walk-in is re-checked at approval (`walk-in-decide.ts`) is also kept in the audit entry only, and the deciding coordinator sees only "This walk-in cannot be approved." The substitution document has no reason field. No client reads or writes audit entries (`firestore.rules`, R-SEC-048), and `audit.list` has no callable today. Tests: `[R-CHK-043]` in `walk-in-request.integration.test.ts` and `attendance-checkin.test.ts`. One condition for later is L5 below. |
| **Late: who sees it** | **Met (P-66 (2)).** The ISA and the event's hosts read it on the check-in document (the rule allows only `personId` and `hostIds`). The coordinator sees it only through `weeklySummary` via `summaries`, which needs `unit_admin` of that unit, as `afterStart` on the exam row. The CSV (`via 'exports'`), the plain `attendance.checkins` callable, the worker's own summary and org-admin reads leave it out. It appears in no notice, no audit entry, no event and no decision. |
| **Late: source** | **Met.** It is set only in `check-in.ts` (own code), and only when the check-in is after the start and the event's `firstCodeShownAt` is before the start. Mark present, admin confirm, substitute and correction write `null`. |
| **Late: a record only** | **Met.** Nothing reads it except the reads above and the late contest. |
| **Late: one correction** | **Partly met.** `contestLate` allows one request, within 21 days, with fixed reasons. The decider is a unit admin who is neither the worker nor a host. Upheld sets `late: null` and `lateCleared`, and the worker is told. Gaps: see **M3**. |
| **No ID data** | **Met.** `requestSubstitute` accepts exactly four keys, and `attested` must be `true`. The substitution stores only `idCheckAttested: true`. There is no method, type or number anywhere. A test sends `redId` and `method` and both are refused. The name search logs the query length, never the text, and returns a display name and ID only. |
| **Walk-in hours** | **Met in the engine, not yet visible to the walk-in.** Nothing in the app decides pay. A decline or expiry keeps the substitution (`declined` or `expired`) and removes nothing. The walk-in gets `walkin_declined` or `walkin_expired`, which say the app isn't a timesheet and send them to the HR timesheet. The original stays `unconfirmed` with minutes counted and goes to the coordinator (P-66 (3)). Gaps: no `myRecords` row yet (**M4**). On the "worked, not approved" wording, see section 4. |
| **Over the limit** | **Met.** The coordinator notice is filled with `{unit}` only (`unitOnly()`). The event carries `personId, unitId, weekKey, slotPath`, and no other unit's minutes or allocations reach the coordinator. The worker also gets `correction_over_limit_worker`. One wording issue: L1. |
| **Copy** | **Matches §6.1 word for word**, except: `{exam}` is written as `{eventKind}`, which is acceptable; `{productCap}` starts a sentence (L13-4); and `walkin_expired` is reworded, which I approve (section 4). Summary labels, the method label and `afterStart` are exact. The screen and error strings (`worker.notRun`, `worker.afterStart`, `worker.lateContest`, `host.walkin.*`, `errors.*`, and `myRecords` "Walk-in not approved") are not in this PR. They belong to the screen tasks (L6). |
| **Labour-relations packet** | **Mostly matches.** Four edits are needed (section 5). |

## 3. Findings

| # | Risk | Finding | Required change |
| --- | --- | --- | --- |
| M1 | **M** *trial* | **An undone Mark present still counts as "check-in ran"** (T-74 ruling (1), which I was asked to confirm). `undo.ts` never clears `firstHostConfirmAt`. One mistaken tap that the professor undoes within 10 s therefore turns every other ISA into "No check-in recorded" and removes their minutes (P-52). The undo exists to cancel mistakes, and P-66 (1) and the labour packet say "if the professor **marks** anyone present". A mark that was undone is not a mark. **Legal does not confirm ruling (1).** | When an undo leaves no live host confirmation inside the window, clear `firstHostConfirmAt`, or recompute it from the confirmations that remain. A shown code still counts. Add a tagged test (R-CHK-033): mark, undo, close with no code shown, and the result is `not_run`. |
| M2 | **M** *trial* | **An original ISA recorded absent through a walk-in approval cannot get the record corrected.** With `originalAbsent: true`, the original gets `no_check_in` with `substitutedBy` and the A-1 notice offering both routes. However, the host cannot mark them present, because the slot now belongs to the walk-in. `contestAttendance` accepts the request, but `correct` refuses it with `NOT_CONTESTABLE`, so it can only run overdue. The notice promises a route that does not work, against FERPA 34 CFR 99.20 and labour packet item 3. Also, `confirmUntil` is `requestedAt + 24 h`, which may already have passed. | Before testers: (a) allow `correct` with `present` on a `substitutedBy` record to change it to the neutral `substituted` record ("Covered by another ISA"), audited, with no minutes moved. The `#orig` credit stays designed but not built. (b) For a substituted original, the noShow notice leaves out the host route and gives only the 21-day request. Add a tagged test. |
| M3 | **M** *trial* | **Late contest: a rejection is never told, and nothing makes anyone decide.** `decideLate` with `rejected` emits no event, so the ISA never learns the outcome. Under 34 CFR 99.20(b)–(c), a decision not to amend must be told to the student together with the right to a hearing. A request also has no decide-by date, overdue path or listing for the decider. | (a) Add a required notice `late_rejected`: "Your department coordinator reviewed your request about your check-in record for {course} {exam} on {date} and didn't change it. If you think it is still wrong, write to your department coordinator or {PRIVACY_CONTACT} to ask for a review under SDSU's records rules." (b) Set `decideBy` to now + 14 days and give the request the same reminders, escalation and overdue notice as the no-show contest (T-44 (2), T-48 (3)). (c) The decider's screen shows only this record (T3-003). |
| M4 | **M** *trial* | **Several safeguards from T-72 are designed but not built.** These are the Needs attention items: "Walk-in to approve" marked "Not eligible for this shift" (L16-1), the coordinator item for a Mark-present-only run (R-CHK-042, L16-5), H-16 for over the limit, and L16-11. Also missing is the walk-in's `myRecords` row "Walk-in not approved" (L16-8). Three live notices already say "Open Needs attention", which does not exist yet. | All of these must ship (T2-015, T2-012, T3-003) before testers are invited. If any of them is not ready by then, the notices that point to it must say "Contact your department admin" instead. |
| L1 | L | `correction_over_limit_worker` fills `{week}` with the ISO key (for example "2027-W10"), which an ISA can't read. | Fill `{week}` with the first day of the week in the org zone, for example "Mon, Mar 8". Fix before testers are invited. |
| L2 | L | `admin_confirm` (a coordinator confirming a not-run exam) shows "Corrected by department admin". Nothing was corrected. | Add method label `admin_confirm`: "Confirmed by department coordinator". |
| L3 | L | Hosts read the whole check-in document, including `lateContest` (reason code and outcome) and the no-show `contest`. The professor therefore learns that the ISA disputed the record. | Acceptable for the trial. The T3-002 screens must not show `lateContest`. Later, move contests off the host-readable document or into a host read that leaves them out. |
| L4 | L | The design pack's data model has no rows for `checkinWindows`, `substitutions`, `substitutionLocks` and `walkInSearches`, or their retention categories. The substitution must be kept under `attendance` (L16-8). | Documentation team: add the rows. `walkInSearches` and `substitutionLocks` are operational and are deleted with the event's records. |
| L5 | L | Audit entries carry the walk-in refusal reason and, for `ledger.workExcluded` and `ledger.workIncluded`, the person's whole-week `workMinutes` across units. `audit.list` lets unit admins and org admins read entries, but nothing calls it today. | Before any callable exposes `audit.list`, it must drop `reason` from `attendance.walkInRefused` and any field that adds up another unit's minutes. Legal reviews it then. |
| L6 | L | Screen and error copy from §6.1 is not in the repo (T-74 ruling (5) moved only the notices to the pack). | T3-002 and T3-003 use §6.1 word for word. Legal reviews it again with the screens. |

## 4. Rulings asked of Legal

- **`walkin_expired` (T-74 ruling (2)): approved as built.** "The record of you proctoring
  {course} {exam} on {date} wasn't decided in time by your department coordinator, so it isn't
  on your record in {product}. {productCap} isn't your timesheet: record the time you actually
  worked on your HR timesheet, and talk to your coordinator if you have questions." The builder
  is right that the literal word swap was not a sentence. The meaning is unchanged.
- **"Worked, not approved" (P-66 (3)).** Legal keeps the app's label as **"Walk-in not
  approved"** (L16-8). The app never verifies work and must not call its credit "worked" (L13-5).
  The notice already tells the walk-in to record the time they actually worked on the HR
  timesheet. That meets the CEO's intent without the app making a statement about hours worked.
- **Ruling (1), undone Mark present: not confirmed.** See M1.
- Ruling (3), a neutral `substituted` record when `originalAbsent` is false: confirmed.
- Ruling (4), client reads of `checkinWindows` and `substitutions` denied: confirmed.

## 5. Labour-relations packet: edits for the Documentation team

The T2-016 section matches the build, apart from these four edits:

1. Item 1: replace "After it closes the professor can still mark people present for 24 hours"
   with "The professor can still mark people present until 24 hours after the exam ends."
2. Item 2: after "The ISA can ask for it to be corrected." add "Their department coordinator
   decides, and the ISA is told the outcome either way." (after M3).
3. Item 3: add "A Mark present that the professor undoes within 10 seconds does not count."
   (after M1).
4. Item 4: after "approves or declines within 24 hours." add "The assigned ISA is recorded as
   'No check-in recorded' only if the coordinator says they were absent, and they can ask for a
   correction." Keep "the walk-in keeps a record of the request" only once M4's `myRecords` row
   exists. Until then, say "the walk-in is told in writing".

## 6. Questions for the human lawyer (adds to the pre-review §9)

1. Is it acceptable for an in-app correction route for lateness to be decided by the
   coordinator, the same person who sees the record, or does SDSU's FERPA hearing procedure need
   a different decider?

## 7. Sources

34 CFR 99.3, 99.10, 99.20, 99.21; 29 CFR 785.11–785.13; HEERA (Gov. Code §3560 ff.), as cited
in the pre-review. Not re-checked on the web today.

## 8. Round 2 re-check — HEAD `63575e7`, decision T-81

I read the code and copy only, as asked. I did not run `pnpm check`; the verifier runs it.

**Round-2 verdict: no High open.** M1, M2 and M3 are closed. M4 is closed for "Needs
attention" but leaves a copy problem (R2-5). Before testers are invited, R2-3 and R2-5 must be
fixed, along with the copy below.

| Item | Result |
| --- | --- |
| M1, undone Mark present | **Closed.** `undo-run.ts` `rederiveHostRun` clears `firstHostConfirmAt`, or moves it to the earliest confirmation still standing, while the window is open. After the close, the undo target follows `checkInRan`. |
| M2, substituted original | **Closed.** The A-1 no-show event is gone for this case, so the original is no longer offered a route that fails. `walkIns.amend` (R-CHK-049) lets a non-party coordinator reverse "absent" once, within 21 days, with a fixed reason. It is audited and the original is told. |
| M3, late correction | **Closed**, at 7 days. `late_rejected` is sent on a rejection. The request has a decide-by date and uses the no-show contest's reminders, escalation and overdue notice. |
| M4, own record | **Closed.** `readOwnWalkIns` gives the walk-in "Walk-in not approved", with 0 minutes and the HR-timesheet line. |
| L1, L2 | **Closed.** The week is shown as its Monday, and the label reads "Confirmed by department coordinator". |

**R2-1 (asked (1)): a 7-day decide-by is not a High, and Legal accepts it.** 34 CFR 99.20(b)
asks for a decision within a reasonable time, and a shorter deadline for the coordinator only
helps the ISA. What matters is that nothing is decided automatically when the deadline passes.
The request goes overdue and escalates, and the record stays unchanged, as with a no-show
contest. The ISA's own 21 days to ask are unchanged. The one risk is more overdue escalations
for the coordinator, which is an operational matter, not a legal one.

**R2-2 (asked (2)): `walkin_original_absent`, final wording (replaces the T-81 draft).** The
draft does not say what the record now shows, or who can change it. Final:

> "Your department coordinator recorded that another ISA covered your shift for {course} {exam}
> on {date} and that you weren't there, so your record shows "No check-in recorded". If you were
> there, tell your department coordinator within 21 days. They can change your record."

**R2-3 (asked (3)): the `late_rejected` wording is confirmed as built. Fail-closed is NOT built
(Medium, trial).** `notifications-facts-checkin.ts` always fills the hard-coded
`PRIVACY_CONTACT = 'the privacy contact named in the privacy notice'`, and there is no "unset"
path. Required:

1. Read the contact from the same deployment setting that `apps/web/src/production-gate.ts`
   checks.
2. If that setting is unset, blank or a placeholder, `checkinSlots` must throw for
   `late_rejected`. The message then stays queued and retries; it is not dropped, and it is not
   sent with the placeholder. An ops alert is raised.
3. Add a tagged test (R-CHK-041).

The CEO supplies the contact before testers are invited.

**R2-4 (asked (4)): amend restores only the original's record, and the hours stay with the
walk-in. Accepted.** The app is not a timesheet (L16-8). Pay for anyone who really worked
follows the HR timesheet, and the original's record no longer shows them as missing. Crediting
both people (`#orig`) can stay designed for now. **Low:** after an amend, the original gets
`walkin_covered_original`, which ends "Nothing else changes". That can mislead someone who
worked. Use a new kind, `walkin_amended_original`:

> "Your record for {course} {exam} on {date} now shows that another ISA covered your shift, not
> that you were missing. {productCap} isn't your timesheet: record the time you actually worked
> on your HR timesheet."

**R2-5 (asked (5)): confirmed, no notice mentions "Needs attention". But the replacement copy
is wrong (Medium, trial).** All three notices go to unit admins, who are the department
coordinators ("Department admin" in the role labels). Two of them tell the coordinators to
contact themselves. `checkin_not_run_admin` also promises that "your department admin will be
told", and nothing tells anyone. Exact replacements:

- `checkin_not_run_admin`: "Check-in didn't run for {course} {exam} in {unit}. Nobody is
  recorded as missing. The professor can confirm until {confirmBy}; after that, you can confirm
  who was there."
- `walkin_refused_coordinator`: "A walk-in in {unit} couldn't be recorded. Nothing has changed
  on anyone's record."
- `review_correction_over_limit`: "Minutes were added back after a correction, and one ISA's
  week in {unit} is now over the weekly limit. The ISA has been told. Nothing else changes
  automatically."

When T2-015 builds Needs attention, Legal reviews these three notices again.

Labour packet: the section 5 edits still stand. In edit 2, keep "the ISA is told the outcome
either way"; it is now true. In edit 4, replace "and they can ask for a correction" with "and,
if they were there, the coordinator can change the record within 21 days". The walk-in's
record line can now stay.

## 9. R-EXM-044 copy — HEAD `8d18804`, decision T-82

I read the code only and did not run `pnpm check`. No High is open.

The rule is sound. Asking the walk-in for their own P-42 "yes" keeps the enrollment answer with
the ISA, and the coordinator never sees an enrollment answer (privacy notice §5, L14-2). The
builder's text needs three changes:

- The request expires 24 hours after it is made. Without a deadline in the notice, the walk-in
  can lose the record without knowing why.
- "The time isn't counted" can be read as a statement about pay. The app only ever speaks about
  its own record (L16-8).
- The notice does not say that the walk-in was recorded in another ISA's place.

**`walkin_confirm_needed` (walk-in), final:**

> "You were recorded as proctoring {course} {exam} on {date} in place of another ISA. Before
> your department coordinator can approve it, confirm in {product} that you aren't taking
> {course}. Do this by {decideBy}. Until it's approved, it isn't on your record in {product}.
> {productCap} isn't your timesheet: record the time you actually worked on your HR timesheet."

Build note: the event's data must carry `expiresAt`. In `notifications-facts-checkin.ts`,
`{decideBy}` must be filled for this kind as well, not only for `walkin_to_decide`. Add a
tagged test (R-EXM-044) to show the date is in the notice.

**`errors.ENROLMENT_CONFIRMATION_REQUIRED` (coordinator, approval screen), final:**

> "You can't approve this walk-in yet. The ISA hasn't answered the course question, and they
> have been asked. You can approve once they answer, until {decideBy}."

Neither sentence says or suggests that the ISA is enrolled. A missing answer is not a "yes". The
engine's own message ("The walk-in must confirm in the app that they aren't enrolled…") is never
shown to anyone. The approval screen uses the sentence above. If the walk-in answers that they
are taking the course, approval is refused with the generic `WALKIN_NOT_ELIGIBLE`, as L16-1
requires.

## 10. Walk-in confirm page `#/confirm/<offering>/<term>` — HEAD `accb453`, R-EXM-045

I read the code only. No High is open.

The page reuses the approved `enrol.body`, which is right. **One change is required before testers
are invited.** As built, the strings say "this course" and never name it. The confirmation is the
ISA's own statement about one course (P-42), and it is the only thing that lets the approval go
ahead. The ISA must therefore see which course they are confirming. Every string that refers to
the course carries `{course}`. The page must also fill `{course}` from the offering in the link.
"Can now approve the time you proctored" is also changed: the coordinator may still decline, and
the app speaks about its record, never about time worked (L16-8).

| Key | Ruling | Final text |
| --- | --- | --- |
| `enrolPage.title` | Changed | "Confirm you're not enrolled in {course} this semester" |
| `enrolPage.sheetTitle` | Changed | "Confirm you're not enrolled in {course} this semester" |
| body | Approved (reuse) | `enrol.body`, word for word |
| `enrolPage.confirm` | Changed | "I'm not enrolled in {course}" |
| `enrolPage.working` | Approved | "Saving" |
| `enrolPage.done` | Changed | "Thank you. Your answer for {course} is saved. Your department coordinator can now decide on the walk-in record." |
| `enrolPage.already` | Changed | "You already confirmed that you're not enrolled in {course} this semester. Nothing more to do." |
| `enrolPage.taking` | Changed | "If you are taking {course}, don't confirm. Tell your department coordinator instead." |
| `enrolPage.offline` | Approved | "You are offline. Connect to the internet to confirm." |
| `enrolPage.bad` | Approved | "This link is not valid. Open it again from your notice." |
| `enrolPage.back` | Approved | "Back to exams" |

Add a test that the page shows the course code from the link, and that the done and already
states never mention hours or approval as certain.
