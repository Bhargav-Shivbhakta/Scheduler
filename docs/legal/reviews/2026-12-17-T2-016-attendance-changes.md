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
