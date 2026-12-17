# T2-013 — Reporting engine (weekly coordinator summary, punch note, unit reports)

- **Owner:** CTO (spec)
- **Builder:** Development team (Claude Sonnet)
- **Verifier:** fresh Opus session. It reads FERPA records (hours, attendance), so least access and audited reads are security-critical.
- **Legal:** pre-review of this spec, then a full review
- **Status:** specified 2026-12-16; Legal pre-review folded in (T-52); build starts after T2-011 Attendance merges

## Goal

Department coordinators can check each ISA's HR timesheet against what the ISA actually proctored (P-48), using Monday–Sunday weeks split at month end (P-50). ISAs get a ready-made punch note for each slot. Unit admins get the design-pack reports: coverage, forecast, hours export, over-cap list and courses without exams. Every report is read-only, server-side, limited to the caller's unit, and audited.

## Sources

- Decisions: P-48, P-50, P-38 (the platform never replaces the timesheet), P-26 / R-SRV-032 (no student-identifying data), T-20 (`workweekStartDay`), T-22 and T-35 (audited admin reads), T-44 and T-48 (attendance states)
- Design pack:
  - engine interfaces, Reporting row
  - API `reports.*`
  - security rules for `people/{p}`, where admins see hours only through reporting functions filtered to their unit
- Rules: area **R-RPT** (new; this task adds the IDs), and every rule whose `design` names Reporting
- `docs/process/build-checklist.md`, every item

## Build (`engines/reporting`)

1. **`summaryPeriods(policy, range)`** (P-50).
   - Returns Monday–Sunday parts, using `workweekStartDay` from org policy and never hard-coding a day.
   - Splits a week where a month ends in the org's time zone.
   - Each part has `{weekKey, monthKey, startsAt, endsAt}` in UTC.
   - Tests cover a month ending on each weekday, DST changes, a year end, and `workweekStartDay` 7 (Sunday).
   - The 20-hour ledger week is untouched. Assert that no Hours code calls this function.
2. **`weeklySummary(ctx, unitPath, periodPart)`** (P-48). Only coordinators and unit admins of that unit can call it. It returns one row group per ISA with proctoring in the unit during that part. Each row has:
   - class, exam title, date
   - scheduled start–end
   - check-in time and method (`code`, `host`, `admin_correction`)
   - who confirmed it, as a role only (host or admin, never another worker's name)
   - status: present, no_show, contested, corrected
   - minutes

   Each ISA's group shows subtotals per part and per month. It reads from Booking and Attendance through ports, never directly. Only the unit's own slots are included, even for an ISA who also works in other units.
3. **Export.** `weeklySummaryCsv` produces the same data as CSV and returns it as a short-lived signed URL (at most 15 minutes) in a private bucket. The object is deleted after 24 hours. CSV injection is neutralised: cells starting with `= + - @` are prefixed.
4. **"Summary ready" notice.** A scheduled job runs when each period part closes. It emits `report.weeklySummaryReady {unitPath, periodPart}` once per unit and part (idempotent, with a consumer mark). Notifications sends the coordinator an email and push saying only that the summary is ready, with a link. The message contains no hours, names or counts.
5. **`punchNote(slot, orgTz)`.** A pure function that returns `"Proctoring: {course} {exam}, {Ddd Mmm D} (scheduled {HH:MM}–{HH:MM})"` in the org's time zone, for example "Proctoring: CS 160 Midterm 2, Thu Dec 18 (scheduled 10:00–11:50)" (Legal R13-1). It is exposed to the worker through the T2-012 read callables for the worker's own slots only.
6. **Unit reports** from the design pack: `coverage`, `forecast`, `hoursExport`, `overCapList`, `coursesWithoutExams`. Callers are unit_admin, plus org_admin for the whole org. The inputs are a path plus a range or termId. Each report pages and sets a row limit.
7. **Audit.** Every summary read, CSV export and report call writes an audit entry with the actor, unit, period and report kind. Use Audit `record`, in the same unit of work as the read view. An audit failure fails the read, so the read fails closed.
8. **Callables** in `apps/functions`: `reports.weeklySummary`, `reports.weeklySummaryCsv` and the `reports.*` set from the design pack. Each one checks org, unit and role, and validates its input.

## Constraints

- No student names, IDs, grades or seat numbers anywhere (R-SRV-032). ISAs appear by their platform display name only to coordinators and admins of their own unit.
- Hours and attendance are FERPA records: least access, and every read audited. Nothing personal goes in email bodies, push text or logs.
- Nothing is sent to PeopleSoft or any HR system (P-38).
- Durations are whole minutes. Data is stored in UTC and shown in the org's time zone.
- Engine coverage is at least 90%. Every R-RPT rule has a tagged proving test. Files are at most 200 lines and functions at most 40 lines.
- Fakes must be at least as strict as the adapters (checklist).

## Tests (minimum)

- `[R-RPT-001]` The period split is correct at a month end on every weekday, and at DST changes and the year end.
- `[R-RPT-002]` The ledger week is never split. A month-crossing week still counts toward one 20-hour cap.
- `[R-RPT-003]` A coordinator of unit A cannot read unit B's summary. A worker cannot read any summary.
- `[R-RPT-004]` Every read and export is audited. An audit failure fails the read.
- `[R-RPT-005]` A multi-unit ISA's other-unit slots never appear.
- `[R-RPT-006]` The ready notice contains no hours or names and is sent once per unit and part.
- `[R-RPT-007]` CSV cells are neutralised, and the signed URL expires.
- `[R-RPT-008]` The punch note format and time zone are correct.
- Integration tests on the emulator for the callables and security rules.

## Done when

`pnpm check` and CI pass, a fresh Opus verifier and the Legal review approve, and HANDOFF and CHANGELOG are updated.

## Pay period and deadline (P-51)

- `summaryPeriods` splits at the last calendar day of the month using org policy `payPeriod: 'calendar_month'`.
- The ready job for a month-end part must notify by `timesheetDeadlineDay` (default 1). That is the part's close plus the 24 h of R13-6, and is never later than the deadline day.
- Optional org reminder to ISAs, two days before month end: "Report your {month} hours in your HR timesheet by {deadline}." It contains no hours. Legal must approve the wording.
- Tests: `[R-RPT-017]` month ends of 28, 29, 30 and 31 days; the ready time falls on or before the deadline.

## Legal required changes (binding, T-52)

Legal pre-review: `docs/legal/reviews/T2-013-spec-prereview.md`. The "Exact spec change" column of rows **R13-1 to R13-12** is part of this spec, and its text is copied word for word. Where it differs from the text above, the Legal row wins. Summary:

- **R13-1 (H):** the punch note says "scheduled". Every Copy button shows the line "Punch the times you actually worked…". The note never fills a time field and never shows minutes.
- **R13-2 (H):** the summary is not a time record.
  - It has no mismatch flag, no comparison with punches, no score and no ranking.
  - The "not the official record" notice appears on the screen, in the CSV header and in every report that shows minutes.
  - The ISA sees their own summary, with the same rows, through T2-012, with a link to contest a check-in.
  - No code path feeds the summary into eligibility, claim order, removal, score, hiring or rehiring.
- **R13-3:** each read writes a T-22 disclosure record, with `subjectIds`, recipient, basis and purpose. Refused calls are audited.
- **R13-4:** `unit_admin` of the unit only. Org admins see unit totals only. The platform owner and support have no read path.
- **R13-5:** CSV storage settings, the filename pattern, the handling confirmation before download, the notice as row 1, tab and CR added to the injection characters. A CSV is never sent by email or push.
- **R13-6:** the ready job runs when a period closes plus 24 h. Rows that can still change show "Can still change until…". A changed row shows "Updated…", with one notice that has no content.
- **R13-7:** display labels. A no-show is shown as "No check-in recorded", never "no-show". The CSV uses the same labels.
- **R13-8:** every total covers this unit only and is labelled "in {unit} only". There is no trace of other units in the payload.
- **R13-9:** the summary is computed on request and never stored. Retention follows the `hours` and `attendance` categories. Members whose access ended still appear for the periods they worked.
- **R13-10:** push and email copy word for word, with a sign-in link that holds no token, and a recipient check at send time.
- **R13-11:** Documentation adds a T2-013 section to `docs/legal/labor-relations-packet.md`.
- **R13-12:** exam titles pass the R-SRV-032 checks. A test shows that rows contain only the listed fields.

New tests, in addition to R-RPT-001..008:

- `[R-RPT-009]` the punch note contains "scheduled" and the copy line
- `[R-RPT-010]` the not-a-time-record notice appears on the screen, in the CSV and in the reports
- `[R-RPT-011]` an ISA reads only their own summary
- `[R-RPT-012]` no consumer reads summary data
- `[R-RPT-013]` disclosure records
- `[R-RPT-014]` org admin, platform owner, host and worker are refused per-person rows
- `[R-RPT-015]` ready notice timing and "Can still change"
- `[R-RPT-016]` display labels

## Carried from T2-009 Legal review (L-9, T-54)

This must be done before any org goes `active`. An ISA's own enrollment-match record is the record used for the not-enrolled check, and it is stored in retention category `enrollment`. It needs two things:
- A records-request export path. `reports.myRecords` returns the caller's own enrollment-match flags and their hours and attendance records, as an inspection disclosure (FERPA 99.10).
- An `enrollment` retention schedule, set by the university and never defaulted (T-23).

These can be built in T2-013 round 3 or in a follow-up. Track them under rule R-RPT-020 (R-RPT-018 and R-RPT-019 are used by T2-013 round 2, T-60).
