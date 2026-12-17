# T3-003: Coordinator (unit admin) and admin screens

- **Owner:** CTO (spec)
- **Builder:** Development team (Claude Sonnet)
- **Verifier:** fresh **Opus** session for the over-20 decision, walk-in approvals, temporary proctors and access windows, tester and role management (sign-in and tenant isolation are security-critical, CLAUDE.md); fresh Sonnet session for the rest; plus an accessibility pass.
- **Legal:** pre-review of this spec before the build, then a copy review recorded in `docs/legal/reviews/`. Every sentence marked "Legal to approve" is a draft until then; sentences already approved by Legal are marked **approved** and are used word for word.
- **Status:** specified 2026-12-17. Not started.
- **Visual polish:** follows the design canvas, which still waits for CEO sign-off. Until then the build uses the approved design system only (`GlassSurface`, `SlotCard`, `StatusBadge`, `Button`, `TextField`, `WarningBanner`); tables, forms and every FERPA list sit on solid surfaces (R-UX-017, T-57 (6)).

## Goal

The department coordinator (unit admin; a unit may have several, P-44) runs a term with little work: decide over-20 requests and walk-ins, review the weekly summary against timesheets, act on the Needs-attention list, add temporary proctors, upload the three files, and (in the demo org only) manage testers. The organization admin sees unit totals only (R13-4).

## Depends on

| Need | Where | State |
| --- | --- | --- |
| Over-20 requests (`overcap.list/get/decide`) | T2-008 | Exists on main |
| Weekly summary, CSV, org unit totals (`reports.*`) | T2-013 | Exists on main |
| Imports (`imports.*`) | T2-009 | Exists on main |
| Walk-in records and decisions (P-59) | Attendance change for P-52..P-59 | **Not built; no task ID yet (CTO to assign)** |
| Access windows and temporary proctors (P-49) | T2-014 | Not specified |
| Needs-attention list (P-63) | T2-015 health check | Not specified |
| Tester allow-list and demo roles (P-64) | Identity / staging | Decided, not built |

Until these merge the screens run on the mock server, which implements the contracts below exactly, with every error code.

## Sources

- **Decisions:** P-25, P-40, P-44, P-48..P-51, P-52, P-57, P-59, P-63, P-64, T-22, T-52, T-53, T-56, T-60, T-61, T-64, T-66, T-67.
- **Feature register:** sections 5 (OC-17..OC-23), 14 (WS-01..WS-16), 15 (IM-01..IM-18), 16 (TP-01..TP-13), 12 (NS-04).
- **Legal:** `T2-013-spec-prereview.md` (R13-1..R13-12), `T2-013-reporting.md` (L13-1..L13-10), `2026-12-16-T2-008-overcap.md`, `T2-009-import.md`.
- **Pack copy already in code:** `packs/proctoring/reporting-copy.ts`, `engines/booking/overcap/text.ts`, `engines/import/commit-additions.ts`. The screen copies these into `strings.json`, and a test fails if the two differ by one character.
- **Checklist:** items 16, 17, 33, 35, 36 and every screen item (41–55).

## Navigation and roles

- Coordinator tabs: **Home** (Needs attention), **Requests** (over-20 and walk-ins), **Summary**, **People** (roster, temporary proctors, uploads), **More**. CTO to confirm.
- A coordinator of two units gets a unit picker on each tab; never a combined view (WS-13, R13-8).
- The org admin sees **Units** (totals only) and **More**. The platform owner sees **Testers** only, and only in an org flagged `demo` (P-64).
- Multi-role people switch role as in T3-002.

## Screens and states

Every screen has these five states, each with its own sentence and a screenshot: **loading** (skeleton, `aria-busy`), **empty**, **offline** (banner plus "Decisions and uploads need a connection."), **error** (the fixed sentence for the code, never raw, with "Try again"), **permission denied** ("You don't manage this department." with a link to Home; it never says who does).

| # | Screen | What it shows | Empty state |
| --- | --- | --- | --- |
| A1 | **Over-20 decisions** (T2-008, OC-21) | Pending requests soonest expiry first, "Due in 3 h" as text. Row: ISA display name, exam, week, this unit's minutes, reason label, other-job note, status. Open → decision sheet | "No requests waiting." |
| A2 | **Decision sheet** | The worker's numbers in a sentence; Approve needs the coordinator checkbox; Decline needs a fixed reason (`DECLINE_REASONS`); a request this unit can't approve shows `TOO_LOW_COORDINATOR_TEXT` and Decline only | — |
| A3 | **Weekly summary** (T2-013) | Unit picker, week and part picker (Mon–Sun split at month end, P-50), Legal notice at the top, "Not final" banner before `readyAt`, rows per ISA A–Z, 50 a page, part and month subtotals "in {unit} only", "Generated…", per-row "Can still change until…" and "Updated…" | "No proctoring in {unit} from {start} to {end}." and no CSV button (WS-08) |
| A4 | **CSV download** sheet | Handling notice and an acknowledgement checkbox; then a 15-minute link | — |
| A5 | **Needs attention** (P-63) | Items the nightly check would not decide: no-show vs present, over-20, "Check-in not run" exams, unclear mismatches, contests due, walk-ins due; each with its due date and one action | "Nothing needs your attention." |
| A6 | **Walk-in approvals** (P-59) | Exam, absent ISA, walk-in ISA, recorded by "Professor", due (recorded + 24 h). Approve hours to the walk-in; separately choose for the absent ISA "Record as No check-in recorded" or "Leave as is"; or Decline with a fixed reason | "No walk-ins waiting." |
| A7 | **Temporary proctors and access windows** (P-49) | Workers with access start and end (org zone), "Ends in 6 days" label, Add, Extend, End early | "No temporary proctors in {unit}." |
| A8 | **Roster** | Active members with role and access end; reinstate (T-58) | "No one on the roster yet. Upload the ISA roster." |
| A9 | **Uploads** (T2-009) | Three uploads (schedule, enrollment, ISA roster) plus faculty file; column mapping; preview; issues grouped by code with counts (first 200 per code, IM-15); hosts preview; removal preview; attestation; typed count; commit progress | "No upload in progress." |
| A10 | **Exams of the unit** | Every exam of the unit; change and cancel after lock reuse the T3-002 exam editor (R-ACC-015); frozen once check-in opens | "No exams posted in {unit} yet." |
| A11 | **Testers** (P-64, demo org only) | Invited testers (name, email, roles held), Invite, Grant or remove a role, Remove tester | "No testers yet. Invite one." |
| A12 | **Unit totals** (org admin, R13-4) | Per unit: head count of ISAs with proctoring and scheduled minutes for the part, with the Legal notice; no per-person row, no drill-down | "No proctoring in any unit for this period." |

## Callables

"Exists" = deployed on main; "T2-012" = in the T2-012 contract; **NEW** = in neither.

| Callable | Screen | Input → output | State |
| --- | --- | --- | --- |
| `overcap.list` / `.get` / `.decide` | A1, A2 | as the design pack; `decide` takes `coordinatorConfirmed`, `coordinator-v1`, fixed decline reason and `version`; every read writes a disclosure | Exists |
| `reports.weeklySummary` / `.weeklySummaryCsv` | A3, A4 | `{ unitPath, weekKey, monthKey }` (the part) → rows, `notice`, `readyAt`, subtotals / signed URL (≤ 15 min), `acknowledged: true` required | Exists |
| `reports.hours` with `orgPath` | A12 | → unit totals only | Exists |
| `attention.list` / `.resolve` | A5 | `{ unitPath, page }` → items `{kind, path, dueAt}` / `{ itemPath, action }` | **NEW** (T2-015) |
| `attendance.correct` | A5 (contests) | as T2-011 | Exists |
| `walkIns.list` / `.decide` | A6 | `{ unitPath, page }` / `{ walkInPath, decision: 'approve' \| 'decline', absentOutcome: 'no_check_in' \| 'leave', reason?, version }` | **NEW** |
| `members.list` | A7, A8 | `{ unitPath, page, kind? }` → members with roles and `accessEndsAt` | **NEW** |
| `members.addTemporary` / `.extendAccess` / `.endAccess` | A7 | `{ unitPath, email, startsOn, endsOn }` / `{ membershipPath, endsOn, version }` / `{ membershipPath, version }` | **NEW** (T2-014) |
| `imports.uploadUrl` / `.start` / `.issues` / `.fix` / `.previewHosts` / `.previewRemovals` / `.commit` / `.reinstate` | A8, A9 | as T2-009 | Exists |
| `imports.get` | A9 | `{ importPath }` → status, progress "412 of 1,280", `startedAt` (IM-10, IM-11) | **NEW** |
| `events.listUnit` | A10 | `{ unitPath, from, to }` → events with `canEdit` | **NEW** |
| `events.update` / `.cancel` | A10 | as T3-002 | Exists |
| `testers.list` / `.invite` / `.remove` | A11 | `{ orgPath }` / `{ orgPath, email, name }` / `{ testerPath }`; refused unless the org is `demo` | **NEW** |
| `roles.grant` / `.revoke` | A11 | `{ orgPath, personId, unitId, role }`; demo org only | **NEW** |
| `prefs.get` / `.update` | More | as T3-001; coordinator notices are all required and shown locked | T2-012 |

## Constraints

- Follow CLAUDE.md and T3-001's constraints. Branch `phase3/t3-003-admin-screens`, worktree `/home/claude/wt-t3-003`. No new UI dependency without a pinned version.

## Exact copy

**Approved by Legal, word for word** (from the pack files):

- Summary notice (R13-2 (b)): "Scheduled proctoring credit and check-in records from the proctoring scheduling app. This is not a timesheet and not the official record of hours worked; the HR timesheet is. Times can differ for valid reasons (early arrival, an exam that ran over, a late host confirmation). Records may still change while a check-in can be confirmed or contested. Talk to the ISA before acting on any difference."
- CSV handling (R13-5 (c)): "This file contains FERPA-protected records of student employees. Keep it only in university-approved storage, share it only with staff who need it for payroll, and delete it when you are done."
- Status labels (R13-7, L13-3): "Checked in" · "No check-in recorded" · "No check-in recorded yet (not final)" · "Under review (ISA asked for a correction)" · "Corrected by {role}".
- Method and role labels (L13-9): "Check-in code" · "Confirmed by professor" · "Corrected by department admin"; "Professor" · "Department admin".
- Accuracy labels (R13-6): "Can still change until {date}" · "Updated {date}" · "Generated {date}" · "in {unit} only".
- Subtotals (L13-5): "Scheduled minutes, this part" · "Scheduled minutes of shifts with a check-in, this part" · "Scheduled minutes, {Month YYYY} so far" · "Scheduled minutes of shifts with a check-in, {Month YYYY} so far" · "Scheduled minutes, all of {Month YYYY}" · "Scheduled minutes of shifts with a check-in, all of {Month YYYY}", each followed by "in {unit} only".
- Not final (L13-6): "Not final. This summary is ready on {date}."
- Coordinator confirmation (`coordinator-v1`): "I confirm this worker's grading for the week of {date} is reduced to {n} hours, so their total work this week, including any other campus job, will not exceed {limit} hours."
- Other job: "Has another campus job. Check total hours." Not approvable here: `TOO_LOW_COORDINATOR_TEXT` as in `engines/booking/overcap/text.ts`.
- Roster attestation (T-61 (3)): "This file lists student employees (ISAs) hired by HR for this unit, not students enrolled in a class."

**New, Legal to approve:**

| Key | Text |
| --- | --- |
| `admin.overcap.due` | "Due in {n} h" / "Due in {n} min" |
| `admin.overcap.decided` | "That request has already been decided." (exists, `strings.json`) |
| `admin.overcap.declineReasons` | "Grading hours can't be lowered" · "Staffing" · "Other" |
| `admin.csv.expired` | "This download link expired. Create a new one." (WS-10) |
| `admin.csv.ack` | "I've read this and will handle the file as described." |
| `admin.attention.intro` | "These need a person to decide. Nothing here changes on its own." |
| `admin.walkin.body` | "The professor recorded {walkIn} as here instead of {absent} for {exam}. They checked a photo ID in person." |
| `admin.walkin.absent` | "For {absent}: Record as No check-in recorded / Leave as is" |
| `admin.walkin.declineReasons` | "Not the right person" · "Not eligible" · "Other" |
| `admin.temp.intro` | "Add someone HR has already hired as an ISA. {product} doesn't hire." |
| `admin.temp.endRequired` | "An end date is required, at most 12 months after the start." |
| `admin.temp.confirm` | "Give {email} proctoring access in {unit} from {start} to {end}? Access ends at 11:59 PM {zone} on {end}." |
| `admin.temp.endsSoon` | "Ends in {n} days" |
| `admin.import.typeCount` | "This adds {n} people. Type {n} to confirm." |
| `admin.import.removeCount` | "This removes {n} people. Type {n} to confirm." |
| `admin.import.removeBody` | "Removed people lose access, their future shifts are released and re-offered, and they get a notice with no reason. This is not a drop." |
| `admin.import.progress` | "Saving {done} of {total} rows. You can close this page; saving continues." |
| `admin.import.busy` | "Another import of this kind is in progress (started {time})." (no name, IM-11) |
| `admin.import.demo` | "Demo University: upload only generated demo files. Never upload real university files." |
| `admin.testers.notice` | "Testers are real people. Invite only people who agreed to test. Their name and email are deleted when testing ends." |
| `admin.units.intro` | "Totals by department only. Department coordinators see each ISA's rows." |

Every error code these callables can return has its own sentence (new: `ALREADY_DECIDED` for walk-ins, `ACCESS_TOO_LONG`, `DUPLICATE_MEMBER`, `EMAIL_DOMAIN_NOT_ALLOWED`, `NOT_DEMO_ORG`, `IMPORT_IN_PROGRESS`), Legal to approve, each with a test that the raw code never shows.

## Time display (P-56 (5), T-66, R-UX-052)

- Every time and date in the org's IANA zone with its abbreviation; a `DeviceTime` line when the device reads differently. Due times ("Due in 3 h") and ready times use the server-corrected clock.
- Summary weeks are Monday–Sunday in the org zone, split at month end (P-50); the 20-hour week is never split. Access end dates mean 23:59 org time (TP-06, CEO to decide). CSV times are in the org zone with the header "Times in {IANA zone}" (WS-11).

## Accessibility (WCAG 2.1 AA)

- axe clean on every screen and state; 200% zoom and 320 px reflow (tables become stacked rows); 44 px targets; one-line labels.
- Tables have real headers and captions; sort order is stated in text; status is text plus icon.
- Sheets: focus to the title, trapped, Escape closes, focus returns. Typed-count fields announce the number to type. Upload progress is a polite live region updated at most every 5 s.

## Small behaviours (each one gets a test; the verifier checks every one)

1. **Expiry and timeouts:** an over-20 request that expires while its sheet is open shows "This request expired." and disables Approve (server decides); a CSV link older than 15 min shows `admin.csv.expired` with one tap to make a new one (audited again); walk-ins and Check-in-not-run items left past 24 h stay on Needs attention and are never decided automatically (P-63; CEO to decide).
2. **Empty:** each screen's sentence above; a part with no rows has no CSV button.
3. **Loading:** skeletons; Decide, Download and Commit stay disabled with a sentence.
4. **Offline:** every write disabled with the offline sentence; a cached summary is never shown (summaries are not stored, R13-9).
5. **Errors:** fixed sentence per code; `VERSION_CONFLICT` reloads the item and keeps the coordinator's choice for review.
6. **Double taps and retries:** every action disables while saving; a repeated decide returns the first decision; a commit retried after a dropped connection shows the server's status (`imports.get`).
7. **Two devices or two coordinators:** the second decision gets `admin.overcap.decided` (OC-22) or `ALREADY_DECIDED`; two imports of one kind get `admin.import.busy`.
8. **Time zones and boundaries:** a week crossing a month end shows two parts; DST weeks (167 h and 169 h) use the server's bounds; a device in another zone; a device clock 5 min off; an access end on a DST day.
9. **Races with other users:** a worker withdraws while the coordinator decides; an exam changes while a walk-in is pending; a member is removed by import while a temporary-access extension is open.
10. **What each role sees:** a coordinator sees only their own unit (no other unit's ID in any payload, R13-8, checklist 33); a coordinator never decides their own request (OC-17, R-HRS-053) and the button is absent with a sentence; the org admin gets totals only; the platform owner sees Testers only and only in a `demo` org; professors and ISAs get permission denied on every admin route.
11. **Audited:** every over-20 list, get and decide; every summary read and CSV export (disclosure records, refusals too); every walk-in decision; every add, extension and early end of access; every import step; every tester invite, role grant and removal.
12. **Limits:** 50 ISAs a summary page; 20 CSV exports an hour per coordinator (WS-12); 50 temporary adds a day per coordinator (TP-11); access at most 12 months; import 5 MB and 20 000 rows (IM-02); first 200 issues per code.

## Tests

- **Unit (Vitest):** pack copy equals `strings.json` word for word; status, method and subtotal labels; the "Not final" banner before `readyAt`; due-time text with a fake server clock; week and month-end parts in the org zone (DST, month end on a Wednesday); typed-count matching; role-based navigation; no free-text field anywhere (checklist 17); nothing written to web storage.
- **Mock server:** every callable above, every error code, disclosure entries asserted, demo-only refusal for testers and roles.
- **e2e (Playwright):** approve and decline an over-20 request; already decided; summary with a month-end split and CSV with acknowledgement and expired link; Needs attention actions; walk-in approve with each absent outcome; add, extend, end a temporary proctor; roster upload with attestation, typed count, issues, removal preview and commit progress; tester invite and role grant in the demo org, refused in a non-demo org; org admin sees totals only; every screen and state in `e2e/screens.ts` (viewports, themes, zoom, touch targets, one-line labels); axe on each.
- **Screenshots:** every screen and state at three sizes (bp-xs, phone, desktop) in light and dark, attached to the PR.

## Choices made in this spec

1. Coordinator tabs Home · Requests · Summary · People · More; org admin Units · More. **CTO to confirm.**
2. Decline reasons come from the engine (`hours_not_reducible`, `staffing`, `other`), not OC-21's proposal. **CTO to confirm.**
3. Summary sorted A–Z, 50 a page, empty period with no CSV, one unit at a time (WS-08, WS-09, WS-13). **CEO to decide.**
4. Unanswered walk-ins and not-run exams stay on Needs attention and are never auto-decided. **CEO to decide.**
5. Access ends at 23:59 org time; a slot must end by then (TP-06, TP-07). **CEO to decide.**
6. Tester management only for the platform owner, only in a `demo` org. **CEO to decide.**
7. Uploads allowed in the demo org with generated files only and the demo warning (IM-08 blocks real orgs until the data agreement). **CEO to decide.**
8. Contest decisions sit on Needs attention through `attendance.correct`, and unit exams (A10) are in scope. **CTO to confirm.**

## Done when

- `pnpm check` and CI pass, including a11y and viewports on every new screen and state.
- Each screen is tested against the mock server for every error code; every small behaviour has a passing, tagged test (rule IDs assigned by the CTO before the build).
- Opus verifier (security-critical parts) and Sonnet verifier approve, recorded in `docs/verification/`.
- Legal pre-review and copy review recorded with no open High; approved text used word for word.
- Screenshots attached to the PR; visual polish re-checked once the CEO signs off the design canvas.
- `HANDOFF.md` and `docs/CHANGELOG.md` updated.
