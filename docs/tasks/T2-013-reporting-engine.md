# T2-013 — Reporting engine (weekly coordinator summary, punch note, unit reports)

- **Owner:** CTO (spec)
- **Builder:** Development team (Claude Sonnet)
- **Verifier:** fresh Opus session. It reads FERPA records (hours, attendance), so least access and audited reads are security-critical.
- **Legal:** pre-review of this spec, then a full review
- **Status:** specified 2026-12-16; build starts after T2-011 Attendance merges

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
5. **`punchNote(slot, orgTz)`.** A pure function that returns `"Proctoring: {course} {exam}, {Ddd Mmm D}, {HH:MM}–{HH:MM}"` in the org's time zone, for example "Proctoring: CS 160 Midterm 2, Thu Dec 18, 10:00–11:50". It is exposed to the worker through the T2-012 read callables for the worker's own slots only.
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
