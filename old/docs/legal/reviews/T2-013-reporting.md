# Legal and compliance review — T2-013 Reporting engine (as built) — 2026-12-16

Reviewer: Legal and compliance team (Claude Opus, fresh session). **This is not legal advice.**
It spots issues and prepares questions for a human lawyer (decision T-14).

**Verdict: Approved for CEO review, with conditions. No High.** One Medium (L13-1, the
labor-relations section, docs only) must be done before any organization goes `active`. The three
wordings the builder left open are given below in exact text (L13-2, L13-3, L13-4). B-1 (no real
data before a signed agreement) still bars real data.

## 1. Scope

Build review of PR #13, branch `phase2/t2-013-reporting`, HEAD `48ab761`, read in a fresh detached
worktree. No code was changed. Read: `CLAUDE.md`; the pre-review `T2-013-spec-prereview.md`
(R13-1..R13-12); decisions P-48, P-50, P-51, T-52, T-59; the builder's note
`2026-12-16-T2-013-as-built-needed.md`; the draft `docs/legal/labor-relations-t2-013-section.md`;
`engines/reporting/*`, `packs/proctoring/reporting-copy.ts`, `apps/functions/src/reports-*` and
`attendance-summary-*`, the Firestore rules diff, `platform/firebase/reports-bucket.md`, and
R-RPT-001..017 in `docs/rules/rules.yaml`. Ran the Reporting, pack-copy and handler tests:
14 files, 84 tests, all pass. Law not re-checked on the web today; citations as in the pre-review.

Risk: **H** High (blocks), **M** Medium (before any organization goes `active`), **L** Low.

## 2. R13 rows as built

| Row | Built? | Evidence and notes |
| --- | --- | --- |
| R13-1 punch note | **Yes, exact** | `shiftNote` gives `Proctoring: {course} {title}, {Ddd Mmm D} (scheduled HH:MM–HH:MM)` in the org zone; `PUNCH_NOTE_COPY_LINE` is my text word for word and is returned with every note; no minutes, no time field. R-RPT-008/009 tests. |
| R13-2 not a time record | **Yes, exact** | `notice()` is my (b) text word for word (product name inserted, see L13-4); on the summary, CSV row 1 and every report page (`notice` field). (a) no timesheet input, mismatch flag or score: shape test R-RPT-010. (c) `mySummary`: worker role, own shifts only, same rows, `contestRef` to ask for a correction, `self` disclosure (R-RPT-011). (d) structure test R-RPT-012: nothing else imports Reporting and it writes only audit entries and events. |
| R13-3 disclosures | **Yes** | `timesheet_review` with `subjectIds`, `school_official`, `legitimate_educational_interest`; aggregate reports log a plain `review` entry with no subjects; refusals return (not throw) so `read.denied` commits; fail closed (R-RPT-004). Hours/over-cap list a superset of the page (L13-8). |
| R13-4 least access | **Yes** | `unit_admin` of that unit only (`requireRole` checks the unit map; org admin is not implied). Org admin gets `orgUnitTotals` (head counts and minutes per unit, no subjects). No platform-owner or support path. |
| R13-5 CSV | **Yes**, one accepted gap | Ack required (`acknowledged: true`) with my (c) text in the pack; row 1 notice; neutralises `= + - @` tab CR; numbers are whole minutes; file name from IDs (`proctoring-summary-{unitId}-{week}-{month}.csv`), `attachment` disposition; private bucket, versioning off, soft delete 0; 15-minute v4 URL; deletion job writes a destruction entry then deletes; link only to the screen. Single-use URLs not available in GCS: accepted ("where supported"). See L13-7. |
| R13-6 accuracy | **Yes** | Ready at close + 24 h (month-end part no later than the deadline day, P-51); "Can still change until", "Updated", "Generated" labels; one content-free updated notice per unit, part and day with my text. See L13-5, L13-6. |
| R13-7 labels | **Yes, exact** | "Checked in", "No check-in recorded", "Under review (ISA asked for a correction)", "Corrected by {role}"; CSV uses the labels; no reason codes or free text in rows. `pending` label: L13-3. Method/role columns: L13-9. |
| R13-8 multi-unit | **Yes** | Facts are unit-scoped; every total carries "in {unit} only"; no other unit ID in the payload (R-RPT-005). The over-cap flag still implies other work; accepted earlier (T2-006 row 7, L). |
| R13-9 retention | **Yes** | Summary computed on request, never stored; `summaries/` and `exports/` denied in Firestore rules; categories `hours`/`attendance`; people whose access ended still shown read-only. CSV kept 24 h: acceptable. |
| R13-10 ready notice | **Yes, exact**; one item open | Push and email text word for word; link `…/summary/{unit}/{week}/{month}`, no token or person ID. The send-time recipient check moves to Notifications (T2-010, unmerged): must be built there (carried, L). |
| R13-11 labor-relations | **Partly** | Draft exists but misses required points: L13-1. |
| R13-12 free text | **Yes** | Rows hold only the listed fields (shape test); Reporting adds no free text. |

## 3. Findings and exact wording

| # | Item | Risk | Finding | Required change / exact text |
| --- | --- | --- | --- | --- |
| L13-1 | Labor-relations section | **M** | The draft omits what R13-11 asked for: what the summary shows, who sees it, that the ISA can contest, that it never feeds score, discipline or hiring, the exact punch-note text, and retention. The discipline point is the core of R13-2. `labor-relations-packet.md` is not on main yet. | Replace the bullets in `docs/legal/labor-relations-t2-013-section.md` with the text in section 4, and paste it into the packet once that file exists. Docs only. |
| L13-2 | Month-end reminder (P-51) | **L** | The proposed "Report your {month} hours…" is acceptable but should say *actually worked*, so it cannot be read as "report your scheduled proctoring", and should say the timesheet is the record. | Push title: **"Timesheet reminder"**. Push / in-app body: **"Enter the hours you actually worked in {month} in your HR timesheet by {deadline}. Your HR timesheet is the official record."** Email subject: **"Timesheet reminder: {month} hours due by {deadline}"**. Email body: **"Enter the hours you actually worked in {month} in your HR timesheet by {deadline}. Your HR timesheet is the official record. {product} does not send hours to HR. Questions about your hours or the deadline go to your department or HR. This email contains no records."** `{month}` = "December 2026"; `{deadline}` = "Friday, January 1, 2027" in the org zone. No hours, names or counts. Send only to people with an active worker membership at send time, one per person. Keep off by default; the org confirms the deadline day with HR before turning it on (pre-review Q3). Update `monthEndReminderText` and remove the PENDING marker. |
| L13-3 | `pending` label | **L** | "Not recorded yet" can read as "the ISA did not check in". `pending` means the close-out has not run (normally 15 minutes after the end, so mostly stuck rows or early reads). For these rows `changeableUntil` is end + 24 h, but a row that becomes "No check-in recorded" can change for another 21 days, so the date shown can be too early. | Label: **"No check-in recorded yet (not final)"**. For `pending` rows, set `changeableUntil` to end + close-out delay + contest window (the latest date the record can change). Tag under R-RPT-016/015. |
| L13-4 | `PRODUCT_NAME` | **L** | "Scheduler" reads as a brand name that has not been cleared (cf. P-45). The notice must be clear when the CSV is read away from the app. | `PRODUCT_NAME = 'the proctoring scheduling app'`, so row 1 reads "Scheduled proctoring credit and check-in records from the proctoring scheduling app. …". Use it only mid-sentence. When the CEO names the product, replace it after a trademark clearance search. |
| L13-5 | Month-to-date subtotals | **L — acceptable** | Month-to-date (1st of the month to end of part, this unit only, recomputed from current records) meets P-50: in the month-end part it is the full pay-period total. It is still scheduled credit, covered by the notice. Two label fixes: "Checked-in minutes" can be read as minutes worked, and the month-end part should say it is the whole month. | Labels: **"Scheduled minutes, this part"**, **"Scheduled minutes of shifts with a check-in, this part"**, **"Scheduled minutes, {Month YYYY} so far"** and, when `monthClosed`, **"Scheduled minutes, all of {Month YYYY}"** (same pattern for the check-in line), each followed by "in {unit} only". Never put a timesheet entry or comparison field beside a total (R13-2 a). |
| L13-6 | Reads before a part is ready | **L** | A unit admin can read a part before `readyAt`; the "Updated" mark and notice count only changes after `readyAt`, so an early reader is not told. Rows that can change do carry "Can still change". | Before `readyAt`, show a banner **"Not final. This summary is ready on {date}."** (in the copy, on screen and CSV row 2), or refuse reads before `readyAt`. |
| L13-7 | Export lifecycle backstop | **L** | The bucket lifecycle deletes at 1 day, the same moment the job acts, so the lifecycle can delete a file before its destruction entry is written. | Set the lifecycle backstop to 2 days. |
| L13-8 | Superset disclosures (T-59 (8)) | **L — accepted** | Hours and over-cap reads record every person in the unit-week, not only the returned page. Over-recording is the safe direction; an ISA inspecting their log may see a read that did not show their row. | Accept for now. Note it in the labor-relations section; per-page subjects when convenient. |
| L13-9 | Method and role columns | **L** | CSV and rows show internal words `code`, `host`, `admin_correction`, `admin`, and "Corrected by admin". | Pack labels: code → **"Check-in code"**, host → **"Confirmed by professor"**, admin_correction → **"Corrected by department admin"**; role host → **"Professor"**, admin → **"Department admin"**. |
| L13-10 | Send-time recipient check (R13-10) | **L — carried** | Moved to Notifications (T2-010). | T2-010 must suppress ready, updated and reminder notices to anyone no longer holding the role at send time. |

## 4. Labor-relations section — exact text (L13-1)

> **Weekly proctoring summary and punch note (T2-013)**
>
> - **What it shows.** For each ISA with proctoring in a unit in a week (weeks split at month
>   end): class, exam, date, scheduled start and end, check-in time, the role that confirmed it
>   (never a name), the check-in status, scheduled credit minutes, and part and month subtotals
>   for that unit only. It never shows other departments' work.
> - **Not a time record.** Every summary, CSV and report says it is scheduled proctoring credit
>   and check-in records, not a timesheet and not the official record of hours worked; the HR
>   timesheet is. Nothing is sent to PeopleSoft or any HR system.
> - **Who sees it.** The unit admin (department coordinator) of that unit only. Org admins see
>   unit totals and head counts only. Every read and export is logged as a FERPA disclosure.
> - **The ISA sees the same data** for their own shifts and can ask for a correction of a missing
>   check-in for 21 days.
> - **No other use.** The summary never feeds eligibility, claim order, removal, any score,
>   discipline, hiring or rehiring, and has no mismatch flag or comparison with punches.
>   Coordinators are told to talk to the ISA before acting on any difference.
> - **Punch note.** "Proctoring: {course} {exam}, {Ddd Mmm D} (scheduled {HH:MM}–{HH:MM})", with:
>   "This note describes the shift for your timesheet comment. Punch the times you actually
>   worked, even if they differ from the schedule. Your HR timesheet is the official record."
> - **Month-end reminder (optional, off by default).** Text as in L13-2.
> - **Retention.** The summary is not stored. CSV files are deleted after 24 hours with a
>   destruction record. Underlying hours and attendance records follow the university's schedule.
> - **Questions for HR / labor relations:** use of the summary in a timesheet dispute or
>   discipline; whether ISAs must be told in writing that coordinators use it (pre-review Q2);
>   the workweek start day and deadline day (Q3).

## 5. Lawyer questions

Pre-review questions 1–4 stay open. Add: 5. Is a reminder to enter hours by a set date acceptable
under the Unit 11 agreement and past practice, given the university, not the vendor, sets that date?
