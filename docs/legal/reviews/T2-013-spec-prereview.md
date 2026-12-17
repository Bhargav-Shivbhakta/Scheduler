# Legal and compliance pre-review — T2-013 Reporting engine (spec) — 2026-12-16

Reviewer: Legal and compliance team (Claude Opus, fresh session). **This is not legal advice.**
It spots issues and prepares questions for a human lawyer (decision T-14).

## 1. Scope

A **pre-build review of the spec** `docs/tasks/T2-013-reporting-engine.md` (main, commit
5d6bdcf). No code exists for it. Read: `CLAUDE.md` (privacy rules), decisions P-48, P-50, P-38,
P-26, T-20 and the ones they cite (P-37, P-49, T-22, T-23, T-24, T-35, T-41), the Reporting row,
`reports.*` API, retention job and `people/{p}` security rule in the design pack, and the earlier
reviews in `docs/legal/reviews/`. It builds on the baseline ("B-n"), T2-008 pre-review and the
T2-009/010/011 pre-review (I9-n, N10-n, T11-n) and does not repeat them. Law was not re-checked
on the web today; citations are as given in those reviews. Verify before quoting.

CEO context: the company does not deal with the union; bargaining, payroll and discipline stay
with the university. B-1 (no real data before a signed agreement) still bars real data.

Risk: **H** High (blocks the build until the spec is changed), **M** Medium (change the spec now;
must be done before any organization goes `active`), **L** Low.

## 2. What the spec already gets right

Read-only, server-side, unit-scoped reports; reads fail closed if the audit write fails; the
confirmer shown as a role, never a name; other-unit slots excluded for multi-unit ISAs; the ready
notice carries no hours, names or counts; nothing sent to PeopleSoft (P-38); short-lived signed
URL and 24 h deletion for the CSV; CSV injection handled; P-50 split kept away from the 20-hour
ledger week; no student data (R-SRV-032).

## 3. FERPA status

ISAs are employed **because** they are students, so the employee-records exclusion in
34 CFR 99.3 ("education records" (b)(3)(ii)) does not apply: their hours, check-ins, statuses
and the weekly summary are **education records** of the ISA (B-1 row 1, T11-6). A department
coordinator checking an ISA's timesheet is a school official with a legitimate educational
interest under 99.31(a)(1), provided the university's annual FERPA notice defines school
officials to cover department staff who approve student-employee time (lawyer question 1).
Every read must be a disclosure record (99.32, T-22). The ISA has a right to inspect the same
record (99.10) and to seek its correction (99.20, T11-1).

## 4. Findings

| # | Area | Law / standard | Risk | Finding | Exact spec change |
| --- | --- | --- | --- | --- | --- |
| R13-1 | Punch note copies scheduled times | FLSA 29 CFR 516.2(a)(7) (hours worked each workday), 29 CFR 785.11–.13 (suffer or permit); B-5, B-7 | **H** | The note gives the **scheduled** times ("10:00–11:50") and the ISA is told to paste it into the timesheet. ISAs will read it as the times to punch. If the exam ran over, or they arrived early to set up, the timesheet then under-records time actually worked (off-the-clock work), and the employer's record is built from our schedule rather than from the employee. The design pack's credit is "exam + 30 min", so the note's times may not even match the credited minutes. | Step 5: change the format to `"Proctoring: {course} {exam}, {Ddd Mmm D} (scheduled {HH:MM}–{HH:MM})"`, e.g. "Proctoring: CS 160 Midterm 2, Thu Dec 18 (scheduled 10:00–11:50)". Beside every Copy button show: **"This note describes the shift for your timesheet comment. Punch the times you actually worked, even if they differ from the schedule. Your HR timesheet is the official record."** The note is never pre-filled into any time field and contains no minutes or totals. Add a rule ID and test that the word "scheduled" and the copy text are present. |
| R13-2 | The summary as evidence in timesheet disputes or discipline | FLSA 29 CFR 516 (the employer keeps the official record); Unit 11 Art. 6 (just cause; counselling becomes grievable once used to justify a penalty), Art. 8; HEERA; P-38, P-39; T11-2; B-7 | **H** | P-48 is built for comparing punches with proctoring. Minutes are **scheduled credit**, the check-in time is not a clock-in, and records can still change (24 h host confirm, 21-day contest, T11-1). A mismatch is therefore not proof of a false punch, but a summary that looks authoritative invites the university to treat it as one, and to discipline on it, with our system as the evidence. The ISA also cannot see what the coordinator sees, so they cannot answer it. | Add to Constraints: "(a) The summary is a **record of scheduled proctoring and check-ins, not a time record**. It has no timesheet input, no PeopleSoft data, no 'mismatch' flag, score or ranking, and no code path compares it with punches. (b) The summary screen, the CSV header and every unit report showing minutes carry: **'Scheduled proctoring credit and check-in records from {product}. This is not a timesheet and not the official record of hours worked; the HR timesheet is. Times can differ for valid reasons (early arrival, an exam that ran over, a late host confirmation). Records may still change while a check-in can be confirmed or contested. Talk to the ISA before acting on any difference.'** (c) The ISA sees their own summary for each period part, the same rows and statuses the coordinator sees, through the T2-012 read callables (`self` / `own_record` / `inspection` disclosure), with a link to contest a check-in. (d) No function reads summary data for eligibility, claim order, removal, score, hiring or rehiring (P-36, P-39). New R-RPT rule IDs and tagged tests for (a), (c) and (d)." Add the summary to the labor-relations packet (R13-11). |
| R13-3 | Disclosure records | FERPA 99.32; T-22, T-24, T-35 (3), T-41 | **M** | Step 7 records actor, unit, period and kind, but not **whose** records were read. T-22 requires `subjectIds`, `recipient`, `recipientKind`, `basis` and `purpose`. Refused attempts must also be audited (T-22, T-37 (6)). | Step 7: "Every summary read, CSV export and report returning per-person rows writes a T-22 disclosure record via `recordRead` in the same transaction: `subjectIds` (person IDs in the returned page or file), `recipient`, `recipientKind: 'school_official'`, `basis: 'legitimate_educational_interest'`, `purpose: 'timesheet_review'` (summary, CSV) or `'review'` (reports). Aggregate-only reports (coverage, forecast, coursesWithoutExams) record a plain audit entry with no subjects. A refused call writes its own audit entry. Tests for each." |
| R13-4 | Who may read; least access | FERPA 99.31(a)(1) (legitimate interest), least access (CLAUDE.md); P-37; P-44 | **M** | (a) Step 2 says "coordinators and unit admins"; there is no separate coordinator role (design pack: unit admin = department coordinator; P-44 allows several, e.g. the chair). (b) Step 6 gives org_admin `hoursExport` and `overCapList` for the whole org, i.e. every ISA's hours across departments, with no stated interest. (c) The platform owner path is not ruled out. | "(a) `weeklySummary` and `weeklySummaryCsv`: role `unit_admin` of that unit only. (b) Per-person reports (`hoursExport`, `overCapList`) are unit-scoped for unit admins; org_admin gets only unit-level totals (minutes and head counts per unit), never per-person rows, unless a later decision records the university's written request. (c) Org admins acting without a unit role, platform owner and support have no read path (P-37; support only under T-24 approval). Tests: org_admin and platform owner refused for per-person rows; a host and a worker refused." |
| R13-5 | CSV export of FERPA data | FERPA 99.31, 99.33 (redisclosure); CSU data classification (Level 2 confidential); I9-5; OWASP CSV injection | **M** | A CSV of education records is acceptable for a school official doing their job, but once downloaded it leaves the platform's controls. The spec's server side is sound; it misses storage settings, file naming, the user's handling duty, and two injection characters. | Step 3 add: "(a) Bucket: private, object versioning off, soft delete 0 days (or counted in the 24 h); the deletion job writes a destruction record. (b) Signed URL single-use where supported, `Content-Disposition: attachment`, filename `proctoring-summary-{unitCode}-{weekKey}-{part}.csv`, never a person's name. (c) Before download the coordinator confirms: **'This file contains FERPA-protected records of student employees. Keep it only in university-approved storage, share it only with staff who need it for payroll, and delete it when you are done.'** (d) First row of the file is the R13-2 (b) notice. (e) Neutralise cells starting with `=`, `+`, `-`, `@`, tab (0x09) or carriage return (0x0D) by prefixing `'`; minutes are written as numbers by the exporter, not from user text. (f) Never attached to email or push. (g) The same rules apply to every `reports.*` export." |
| R13-6 | Accuracy at the time the notice goes out | FERPA 99.20; Ed. Code §89546; T11-1 | **M** | The ready notice fires when the part closes, but a host can still confirm for 24 h and the ISA can contest for 21 days. A coordinator who checks on day 1 sees a `no_show` that may later be corrected and may already have acted on it. | "(a) The ready job runs when the part closes **plus the host-confirm window** (24 h). (b) Each row whose contest window is still open is marked **'Can still change until {date}'**, and the summary shows 'Generated {date time, org tz}'. (c) When a row in a closed part changes (`attendance.corrected`, contest decided), the summary shows **'Updated {date}'** on that row and the coordinator gets one content-free notice: 'A proctoring summary you viewed has been updated.' (d) Tests." |
| R13-7 | Status labels and correction codes | T11-2, T11-3; B-25; P-26 | **M** | The spec lists the status `no_show`. T11-2 requires UI copy "No check-in recorded", never "no-show" or "absent". Correction reason codes must not reveal health or accommodation. | "Display labels: present → 'Checked in'; no_show → **'No check-in recorded'**; contested → 'Under review (ISA asked for a correction)'; corrected → 'Corrected by {role}'. The CSV uses the same labels. Correction reason codes come from the T2-011 fixed list only; never accommodation, disability or health. No free-text notes appear in the summary." |
| R13-8 | Multi-unit privacy | FERPA least access; P-43; T-35 | **M** | Step 2 excludes other-unit slots, but the monthly subtotal, the 20-hour ledger total and `allocatedByUnit` would reveal the ISA's work in other departments. | "Every total in the summary and reports is limited to the caller's unit and labelled **'in {unit} only'**. Never show or export the ISA's all-unit ledger total, other units' names, other units' allocations, or the fact that the ISA works elsewhere. An ISA with no slots in the unit for the part gets no row group. Tests in R-RPT-005 cover the totals and the absence of other unit IDs in the payload, not only in the rows." |
| R13-9 | Retention of the summary | T-23; CSU EO 1031; 29 CFR 516.5–516.6 (reference periods for payroll and time records); P-49 (5); T11-6 | **M** | The spec does not say whether summaries are stored. A stored snapshot is a second copy of FERPA data with its own retention; a computed view has none. | "The summary is computed on request from Booking and Attendance and is **not stored**; the only stored artefacts are the disclosure records and the CSV file (24 h). Underlying records stay in categories `hours` and `attendance` under the org's schedule (set by the university, never defaulted, T-23) and legal holds. Members whose access ended (P-49) still appear for the periods they worked, read-only. If a later decision adds snapshots, they take category `hours` and the same schedule." |
| R13-10 | Ready notice content | N10-1, N10-2; P-48 (2) | **L** | The spec matches N10-1. Fix the copy and the link. | Push title: **"Proctoring summary ready"**; body: **"Open the app to view this week's summary."** Email subject: **"Proctoring summary ready: {unit}, {start}–{end}"**; body: **"The proctoring summary for {unit} for {start}–{end} is ready. Sign in to view it: {link}. This email contains no records."** The link is a plain app route that needs sign-in, with no token or person ID in the URL. Send-time recipient check (N10-2): suppressed if the recipient is no longer a unit admin. Not mutable by the coordinator, mutable by org setting. |
| R13-11 | Labor-relations packet | B-4; T2-008 row 11 | **L** | The summary and punch note change how timesheets are checked, a working-conditions topic for the university. | Definition of done: "Documentation team adds a T2-013 section to `docs/legal/labor-relations-packet.md`: what the summary shows, who sees it, that it is not a time record, that the ISA sees the same data and can contest it, that it never feeds score, discipline or hiring, the punch-note text, and retention." |
| R13-12 | Exam titles and free text | R-SRV-032; P-26 | **L** | Exam titles are host-entered and appear in the summary, CSV and punch note. | "Exam titles pass the R-SRV-032 checks when saved (T2-007 path); Reporting adds no free-text fields. Test that a summary row contains only the listed fields." |

## 5. Questions for the human lawyer (and university HR / labor relations)

1. Does SDSU's annual FERPA notice define school officials to include department coordinators
   reviewing student-employee time? If not, it should before go-live.
2. Is a department allowed to use a vendor's scheduled-shift record when approving PeopleSoft
   time, and must the ISA be told in writing (Unit 11, past practice)?
3. Confirm the CSU workweek start day (P-50 note) and the monthly pay-period cut-off used to
   split weeks.
4. Should coordinators approve time per appointment, so that a multi-department ISA's other
   appointments never need to appear (R13-8)?

## 6. Verdict

**Not ready to build.** Two Highs: R13-1 (punch note invites recording scheduled rather than
actual times) and R13-2 (no "not the official record" notice, no ISA access to the same summary,
no rule against using it for discipline or comparison logic). Both are spec text changes. Once
they and the Medium rows are in the spec, the build may start after T2-011 merges. Legal reviews
the code after the Opus verifier. B-1 still bars real data.

## 7. Sources

As cited in the baseline, T2-008 and T2-009/010/011 reviews (34 CFR 99.3, 99.10, 99.20, 99.31,
99.32, 99.33; 29 CFR 516, 785; Ed. Code §89546; HEERA; UAW 4123 Unit 11 Art. 6, 8; CSU EO 1031;
OWASP CSV Injection). Not re-checked on the web today.
