# T3-003: Coordinator (unit admin) and admin screens

- **Owner:** CTO (spec)
- **Builder:** Development team (Claude Sonnet)
- **Verifier:** fresh **Opus** session for the over-20 decision, walk-in approvals, temporary proctors and access windows, tester and role management (sign-in and tenant isolation are security-critical, CLAUDE.md); fresh Sonnet session for the rest; plus an accessibility pass.
- **Legal:** pre-review done (`docs/legal/reviews/2026-12-17-T3-002-003-spec-prereview.md`, L3-n), folded in by T-71. All copy below is approved by Legal and used word for word. A copy review follows the build.
- **Status:** specified 2026-12-17; Legal changes folded (T-71). Not started. Items Legal marks *trial* must be built and verified before any tester is invited.
- **Visual polish:** follows the design canvas, which still waits for CEO sign-off. Until then the build uses the approved design system only (`GlassSurface`, `SlotCard`, `StatusBadge`, `Button`, `TextField`, `WarningBanner`); tables, forms and every FERPA list sit on solid surfaces (R-UX-017, T-57 (6)).

## Goal

The department coordinator (unit admin; a unit may have several, P-44) runs a term with little work: decide over-20 requests and walk-ins, review the weekly summary against timesheets, act on the Needs-attention list, add temporary proctors, upload the three files (never in a trial org), and the platform owner manages testers in the trial org through T2-017. The organization admin sees unit totals only (R13-4).

## Depends on

| Need | Where | State |
| --- | --- | --- |
| Over-20 requests (`overcap.list/get/decide`) | T2-008 | Exists on main |
| Weekly summary, CSV, org unit totals (`reports.*`) | T2-013 | Exists on main |
| Imports (`imports.*`) | T2-009 | Exists on main |
| Walk-in records and decisions (P-59, P-66) | T2-016 | Specified, not built |
| Access windows and temporary proctors (P-49) | T2-014 | Specified |
| Needs-attention list (P-63) | T2-015 health check | Specified |
| Trial org, `trialAdmin.*`, trial gate, `trial.banner` (P-65, P-67) | T2-017 | Specified |

Until these merge the screens run on the mock server, which implements the contracts below exactly, with every error code.

## Sources

- **Decisions:** P-65, P-66, P-67, T-69, T-71, P-25, P-40, P-44, P-48..P-51, P-52, P-57, P-59, P-63, P-64, T-22, T-52, T-53, T-56, T-60, T-61, T-64, T-66, T-67.
- **Feature register:** sections 5 (OC-17..OC-23), 14 (WS-01..WS-16), 15 (IM-01..IM-18), 16 (TP-01..TP-13), 12 (NS-04).
- **Legal:** `T2-013-spec-prereview.md` (R13-1..R13-12), `T2-013-reporting.md` (L13-1..L13-10), `2026-12-16-T2-008-overcap.md`, `T2-009-import.md`.
- **Pack copy already in code:** `packs/proctoring/reporting-copy.ts`, `engines/booking/overcap/text.ts`, `engines/import/commit-additions.ts`. The screen copies these into `strings.json`, and a test fails if the two differ by one character.
- **Checklist:** items 16, 17, 33, 35, 36 and every screen item (41–55).

## Navigation and roles

- Coordinator tabs: **Home** (Needs attention), **Requests** (over-20 and walk-ins), **Summary**, **People** (roster, temporary proctors, uploads), **More**. (T-69; uploads entry hidden in a trial org).
- A coordinator of two units gets a unit picker on each tab; never a combined view (WS-13, R13-8).
- The org admin sees **Units** (totals only) and **More**. The platform owner sees **Testers** (`#/owner/trial`) only, and only for a `kind: 'trial'` org (T2-017 §3, L3-2). As a tester the owner holds `worker` only and never a coordinator or admin view (P-67).
- **Trial org (L3-15).** Every screen shows `trial.banner` in the shell (it does not replace the draft banner); the exam editor (A10) shows `trial.editorNote` above Save (`docs/tasks/T2-017-trial-copy.md` §2).
- Multi-role people switch role as in T3-002.

## Screens and states

Every screen has these five states, each with its own sentence and a screenshot: **loading** (skeleton, `aria-busy`), **empty**, **offline** (banner plus "Decisions and uploads need a connection."), **error** (the fixed sentence for the code, never raw, with "Try again"), **permission denied** ("You don't manage this department." with a link to Home; it never says who does).

| # | Screen | What it shows | Empty state |
| --- | --- | --- | --- |
| A1 | **Over-20 decisions** (T2-008, OC-21) | In a trial org: `admin.overcap.trialOff` only (L3-10). Otherwise pending requests soonest expiry first, "Due in 3 h" as text. Row: ISA display name, exam, week, this unit's minutes, reason label, other-job note, status. Open → decision sheet | "No requests waiting." |
| A2 | **Decision sheet** | The worker's numbers in a sentence; Approve needs the coordinator checkbox; Decline needs a fixed reason (`DECLINE_REASONS`); a request this unit can't approve shows `TOO_LOW_COORDINATOR_TEXT` and Decline only | — |
| A3 | **Weekly summary** (T2-013) | Unit picker, week and part picker (Mon–Sun split at month end, P-50), Legal notice at the top, "Not final" banner before `readyAt`, rows per ISA A–Z, 50 a page, part and month subtotals "in {unit} only", "Generated…", per-row "Can still change until…" and "Updated…"; `admin.summary.afterStart` on a row where Lateness allows. In a trial org, no CSV button and `admin.csv.trialOff` (L3-11) | "No proctoring in {unit} from {start} to {end}." and no CSV button (WS-08) |
| A4 | **CSV download** sheet (hidden in a trial org) | Handling notice and an acknowledgement checkbox; then a 15-minute link | — |
| A5 | **Needs attention** (P-63) | Items the nightly check would not decide, labelled with `admin.attention.kinds` (L3-9); each with its due date (`admin.due.overdue` once past due) and one action | "Nothing needs your attention." |
| A6 | **Walk-in approvals** (P-59, P-66) | `admin.walkin.body`; exam, absent ISA, walk-in ISA, recorded by "Professor", due (recorded + 24 h). Approve moves hours to the walk-in; for the absent ISA, `admin.walkin.absent` with **neither choice preselected**, and Approve disabled until one is chosen (L3-7); or Decline with `admin.walkin.declineReasons`. See Walk-in decisions | "No walk-ins waiting." |
| A7 | **Temporary proctors and access windows** (P-49) | Workers with access start and end (org zone), "Ends in 6 days" label, Add, Extend, End early. In a trial org read-only with `admin.temp.trialOff` (L3-14) | "No temporary proctors in {unit}." |
| A8 | **Roster** | Active members with role and access end; reinstate (T-58) | "No one on the roster yet. Upload the ISA roster." |
| A9 | **Uploads** (T2-009; never in a trial org, L3-1) | Three uploads (schedule, enrollment, ISA roster) plus faculty file; column mapping; preview; issues grouped by code with counts (first 200 per code, IM-15); hosts preview; removal preview; attestation; typed count; commit progress | "No upload in progress." |
| A10 | **Exams of the unit** | Every exam of the unit; change and cancel after lock reuse the T3-002 exam editor (R-ACC-015); frozen once check-in opens | "No exams posted in {unit} yet." |
| A11 | **Testers** (`#/owner/trial`, trial org only; T2-017 §3) | Header "Trial ends {date} ({zone}). All trial data is deleted within 7 days after that.", `admin.testers.notice`, the trial gate (T2-017 §0). Rows: name, email, roles, "Agreed {date}" or "Invited, not yet agreed". Invite (needs the consent date), Grant or remove a role, Remove tester (`admin.testers.removeConfirm`) | "No testers yet. Invite one." |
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
| `members.addTemporary` / `.extendAccess` / `.endAccess` | A7 | `{ unitPath, email, startsOn, endsOn }` / `{ membershipPath, endsOn, version }` / `{ membershipPath, version }`; `addTemporary` refuses in a trial org | **NEW** (T2-014) |
| `imports.uploadUrl` / `.start` / `.issues` / `.fix` / `.previewHosts` / `.previewRemovals` / `.commit` / `.reinstate` | A8, A9 | as T2-009; every one refuses `NOT_AUTHORIZED` in a trial org | Exists |
| `imports.get` | A9 | `{ importPath }` → status, progress "412 of 1,280", `startedAt` (IM-10, IM-11) | **NEW** |
| `events.listUnit` | A10 | `{ unitPath, from, to }` → events with `canEdit` | **NEW** |
| `events.update` / `.cancel` | A10 | as T3-002 | Exists |
| `trialAdmin.list` / `.add` / `.setRoles` / `.remove` | A11 | as T2-017 §3 (consent date, owner `worker` only, erase); refused outside a trial org with `NOT_AUTHORIZED` and `errors.NOT_TRIAL_ORG` | T2-017 |
| `prefs.get` / `.update` | More | as T3-001; coordinator notices are all required and shown locked | T2-012 |

## Constraints

- **Trial-org switches (L3-1, L3-10, L3-11, L3-14), enforced on the server, *trial*.** In a `kind: 'trial'` org: uploads are off; the People tab shows no Uploads entry; every `imports.*` callable refuses with `NOT_AUTHORIZED` (T2-017 §2), and `#/admin/uploads` reached by URL shows `admin.import.trialOff`. `overCapRequestsEnabled` is false and A1 shows `admin.overcap.trialOff`; to test the flow, use the demo org. `reports.weeklySummaryCsv` refuses, A4 is hidden and A3 shows `admin.csv.trialOff`. `members.addTemporary` refuses and A7 shows `admin.temp.trialOff`; only `trialAdmin.add` adds people. In a `kind: 'demo'` org uploads stay allowed with generated files only and `admin.import.demo`.
- **Early leavers (L3-12).** Removing a tester, or a tester's own request, deletes within 7 days the person document, Auth user, device and feed tokens and outbox entries; their name becomes "Removed tester" in audit and disclosure entries (T2-017 §3).
- **Lateness (L3-8, P-66 (2)), rule R-CHK-035.** `admin.summary.afterStart` is shown on the summary row for the coordinator's **own department's** exams only, and only for a check-in by the ISA's own code (never Mark present, a walk-in or a not-run confirmation), with the limits in T3-002 "Lateness": neutral style, no count, total, column, sort, filter, Needs-attention item, CSV column or per-ISA history; it changes no score, claim, eligibility or discipline. A record only while P-30 is off.
- **Walk-in decisions (P-66 (3), L3-7, L3-16).** Approve moves the hours; the method label is "Walk-in, approved by department admin" (in `reporting-copy.ts` and the pack-copy test). If "Record as \"No check-in recorded\"" is chosen, the absent ISA gets the required notice `attendance.noShow` (A-1) and can contest it in 21 days; the walk-in gets a required notice when the hours move. **Decline:** the walk-in's time is recorded as "worked, not approved" (label `admin.walkin.workedNotApproved`, draft "Worked, not approved", **Legal to word**), no hours move, it stays on the coordinator's list, and the department coordinator handles the case with HR; the app never decides pay. "Not eligible for this shift" carries no reason (L3-5).
- **No-show wording (L3-9).** No screen, string or test fixture shows "no-show", "absent", "missed" or "failed"; the T3-001 copy test extends to `admin.*`.
- **Screenshots (L3-18).** Mock server and generated names only; never the trial or staging org; a test fails if a screenshot fixture contains an `@sdsu.edu` address.
- Follow CLAUDE.md and T3-001's constraints. Branch `phase3/t3-003-admin-screens`, worktree `/home/claude/wt-t3-003`. No new UI dependency without a pinned version.

## Exact copy

**Approved by Legal, word for word** (from the pack files):

- Summary notice (R13-2 (b)): "Scheduled proctoring credit and check-in records from the proctoring scheduling app. This is not a timesheet and not the official record of hours worked; the HR timesheet is. Times can differ for valid reasons (early arrival, an exam that ran over, a late host confirmation). Records may still change while a check-in can be confirmed or contested. Talk to the ISA before acting on any difference."
- CSV handling (R13-5 (c)): "This file contains FERPA-protected records of student employees. Keep it only in university-approved storage, share it only with staff who need it for payroll, and delete it when you are done."
- Status labels (R13-7, L13-3): "Checked in" · "No check-in recorded" · "No check-in recorded yet (not final)" · "Under review (ISA asked for a correction)" · "Corrected by {role}".
- Method and role labels (L13-9): "Check-in code" · "Confirmed by professor" · "Corrected by department admin"; "Professor" · "Department admin". Added by L3-16: "Walk-in, approved by department admin".
- Accuracy labels (R13-6): "Can still change until {date}" · "Updated {date}" · "Generated {date}" · "in {unit} only".
- Subtotals (L13-5): "Scheduled minutes, this part" · "Scheduled minutes of shifts with a check-in, this part" · "Scheduled minutes, {Month YYYY} so far" · "Scheduled minutes of shifts with a check-in, {Month YYYY} so far" · "Scheduled minutes, all of {Month YYYY}" · "Scheduled minutes of shifts with a check-in, all of {Month YYYY}", each followed by "in {unit} only".
- Not final (L13-6): "Not final. This summary is ready on {date}."
- Coordinator confirmation (`coordinator-v1`): "I confirm this worker's grading for the week of {date} is reduced to {n} hours, so their total work this week, including any other campus job, will not exceed {limit} hours."
- Other job: "Has another campus job. Check total hours." Not approvable here: `TOO_LOW_COORDINATOR_TEXT` as in `engines/booking/overcap/text.ts`.
- Roster attestation (T-61 (3)): "This file lists student employees (ISAs) hired by HR for this unit, not students enrolled in a class."

**New, ruled by Legal (L3 §4.2, word for word):**

| Key | Text |
| --- | --- |
| `admin.overcap.due` | "Due in {n} h" / "Due in {n} min" |
| `admin.due.overdue` | "Past due since {date time}. Nothing changes until you decide." |
| `admin.overcap.decided` | "That request has already been decided." |
| `admin.overcap.declineReasons` | `hours_not_reducible` "Grading hours can't be lowered this week" · `staffing` "Department staffing needs" · `other` "Other reason" |
| `admin.overcap.trialOff` | "Over-20 requests are off in this trial." |
| `admin.csv.expired` | "This download link expired. Create a new one." |
| `admin.csv.ack` | "I've read this and will handle the file as described." |
| `admin.csv.trialOff` | "Downloads are off in this trial, so that all trial data can be deleted when it ends." |
| `admin.summary.afterStart` | "Checked in at {time}, after the exam started" |
| `admin.attention.intro` | "These need a person to decide. Nothing here changes on its own." |
| `admin.attention.kinds` | "Check-in record to review" · "Over-20 request" · "Check-in not run" · "Records that don't match" · "Correction request" · "Walk-in to approve" |
| `admin.walkin.body` | "The professor recorded {walkIn} as here instead of {absent} for {exam}. The professor confirmed they checked a photo ID in person." |
| `admin.walkin.absent` | Legend "For {absent}:" · choices "Record as \"No check-in recorded\"" / "Leave as is" · help "{absent} is told if a missing check-in is recorded, and can ask for a correction." |
| `admin.walkin.declineReasons` | "Couldn't confirm who it was" · "Not eligible for this shift" · "Other reason" |
| `admin.temp.intro` | "Add someone HR has already hired as an ISA. {product} doesn't hire." |
| `admin.temp.endRequired` / `.confirm` / `.endsSoon` | "An end date is required, at most 12 months after the start." / "Give {email} proctoring access in {unit} from {start} to {end}? Access ends at 11:59 PM {zone} on {end}." / "Ends in {n} days" |
| `admin.temp.trialOff` | "In this trial, only invited testers can have access." |
| `admin.import.typeCount` / `.removeCount` / `.removeBody` / `.progress` / `.busy` | "This adds {n} people. Type {n} to confirm." / "This removes {n} people. Type {n} to confirm." / "Removed people lose access, their future shifts are released and re-offered, and they get a notice with no reason. This is not a drop." / "Saving {done} of {total} rows. You can close this page; saving continues." / "Another import of this kind is in progress (started {time})." (demo and live orgs only) |
| `admin.import.demo` | "Demo University: upload only generated demo files. Never upload real university files." (demo org only) |
| `admin.import.trialOff` | "Uploads are off in this trial. The trial uses no files from SDSU systems." |
| `admin.testers.notice` | "Testers are real SDSU people. Invite only people who have agreed to test. They must agree to the trial notice before they can use the app. When the trial ends, or when you remove someone, their data is deleted within 7 days." |
| `admin.testers.removeConfirm` | "Remove {name}? They lose access now. Their shifts are released, and their name, email and account are deleted within 7 days." |
| `admin.units.intro` | "Totals by department only. Department coordinators see each ISA's rows." |
| `errors.ALREADY_DECIDED` | "This walk-in has already been decided." |
| `errors.ACCESS_TOO_LONG` | "Access can last at most 12 months. Choose an earlier end date." |
| `errors.DUPLICATE_MEMBER` | "This person already has access in {unit}." |
| `errors.EMAIL_DOMAIN_NOT_ALLOWED` | "Use the person's @sdsu.edu email address." |
| `errors.NOT_TRIAL_ORG` | "Testers can be managed only in a trial organization." |
| `errors.IMPORT_IN_PROGRESS` | same as `admin.import.busy` |
| `trial.banner`, `trial.editorNote`, `legal.a11y` | `docs/tasks/T2-017-trial-copy.md` §2 |

Plural forms: "1 h", "1 min", "1 day" where `{n}` is 1. Each error sentence has a test that the raw code never shows. More links the accessibility statement with `legal.a11y`; no screen claims WCAG conformance before a human audit (L3-17).

## Time display (P-56 (5), T-66, R-UX-052)

- Every time and date in the org's IANA zone with its abbreviation; a `DeviceTime` line when the device reads differently. Due times ("Due in 3 h") and ready times use the server-corrected clock.
- Summary weeks are Monday–Sunday in the org zone, split at month end (P-50); the 20-hour week is never split. Access end dates mean 23:59 org time (TP-06, T-69). CSV times are in the org zone with the header "Times in {IANA zone}" (WS-11).

## Accessibility (WCAG 2.1 AA)

- axe clean on every screen and state; 200% zoom and 320 px reflow (tables become stacked rows); 44 px targets; one-line labels.
- Tables have real headers and captions; sort order is stated in text; status is text plus icon.
- Sheets: focus to the title, trapped, Escape closes, focus returns. Typed-count fields announce the number to type. Upload progress is a polite live region updated at most every 5 s.

## Small behaviours (each one gets a test; the verifier checks every one)

1. **Expiry and timeouts:** an over-20 request that expires while its sheet is open shows "This request expired." and disables Approve (server decides); a CSV link older than 15 min shows `admin.csv.expired` with one tap to make a new one (audited again); walk-ins and Check-in-not-run items left past 24 h stay on Needs attention with `admin.due.overdue` and are never decided automatically (P-63, T-69).
2. **Empty:** each screen's sentence above; a part with no rows has no CSV button.
3. **Loading:** skeletons; Decide, Download and Commit stay disabled with a sentence.
4. **Offline:** every write disabled with the offline sentence; a cached summary is never shown (summaries are not stored, R13-9).
5. **Errors:** fixed sentence per code; `VERSION_CONFLICT` reloads the item and keeps the coordinator's choice for review.
6. **Double taps and retries:** every action disables while saving; a repeated decide returns the first decision; a commit retried after a dropped connection shows the server's status (`imports.get`).
7. **Two devices or two coordinators:** the second decision gets `admin.overcap.decided` (OC-22) or `ALREADY_DECIDED`; two imports of one kind get `admin.import.busy`.
8. **Time zones and boundaries:** a week crossing a month end shows two parts; DST weeks (167 h and 169 h) use the server's bounds; a device in another zone; a device clock 5 min off; an access end on a DST day.
9. **Races with other users:** a worker withdraws while the coordinator decides; an exam changes while a walk-in is pending; a member is removed by import while a temporary-access extension is open.
10. **What each role sees:** in a trial org: `trial.banner` everywhere; no Uploads entry, a direct `#/admin/uploads` shows `admin.import.trialOff`, and the mock refuses every `imports.*` call; A1, A4 and A7 as the trial switches; late only on the own department's rows. A coordinator sees only their own unit (no other unit's ID in any payload, R13-8, checklist 33); a coordinator never decides their own request (OC-17, R-HRS-053) and the button is absent with a sentence; the org admin gets totals only; the platform owner sees Testers only and only for a trial org, and can never be granted `host`, `unit_admin` or org admin (`OWNER_ONLY_WORKER`, P-67); professors and ISAs get permission denied on every admin route.
11. **Audited:** every over-20 list, get and decide; every summary read and CSV export (disclosure records, refusals too); every walk-in decision; every add, extension and early end of access; every import step; every tester invite, role grant, refused owner grant, removal and erase; every walk-in decline recorded as "worked, not approved".
12. **Limits:** 50 ISAs a summary page; 20 CSV exports an hour per coordinator (WS-12); 50 temporary adds a day per coordinator (TP-11); access at most 12 months; import 5 MB and 20 000 rows (IM-02); first 200 issues per code.

## Tests

- **Unit (Vitest):** pack copy equals `strings.json` word for word; status, method and subtotal labels; the "Not final" banner before `readyAt`; due-time text with a fake server clock; week and month-end parts in the org zone (DST, month end on a Wednesday); typed-count matching; role-based navigation; no free-text field anywhere (checklist 17); nothing written to web storage.
- **Mock server:** every callable above, every error code, disclosure entries asserted, trial-only refusal for `trialAdmin.*`, trial-org refusals for `imports.*`, CSV, over-20 and `addTemporary`.
- **e2e (Playwright):** approve and decline an over-20 request; already decided; summary with a month-end split and CSV with acknowledgement and expired link; Needs attention actions; walk-in approve with each absent outcome; add, extend, end a temporary proctor; roster upload with attestation, typed count, issues, removal preview and commit progress; tester invite (consent date, "Invited, not yet agreed") and role grant in the trial org, refused in a non-trial org, owner refused `unit_admin`; upload refused in a trial org; walk-in approve with neither absent choice preselected, decline shown as "worked, not approved"; late shown only for code check-ins on own-department rows; org admin sees totals only; every screen and state in `e2e/screens.ts` (viewports, themes, zoom, touch targets, one-line labels); axe on each.
- **Screenshots:** every screen and state at three sizes (bp-xs, phone, desktop) in light and dark, attached to the PR.

## Choices made in this spec

All settled by T-69 (CTO defaults, which the CEO may override), P-65, P-66 and L3-1/L3-2: tabs; engine decline reasons; summary A–Z, 50 a page, one unit at a time; no automatic walk-in or not-run decisions; access ends 23:59 org time; tester management for the platform owner only, in a trial org, through `trialAdmin.*`; uploads off in the trial org, allowed in the demo org with generated files only; contest decisions on Needs attention and A10 in scope.

## Legal required changes (folded, T-71)

From `docs/legal/reviews/2026-12-17-T3-002-003-spec-prereview.md`: L3-1 (H) uploads off and `imports.*` refused in trial orgs · L3-2 (H) A11 on `trialAdmin.*`, `testers.*`/`roles.*`/`NOT_DEMO_ORG` deleted, consent state, end-date header, remove confirm, 14-day lapse (T2-017), notice text · L3-7 (M) absent-ISA choice unselected, notices · L3-8 (M) lateness, own department only (P-66 (2)) · L3-9 (M) attention kinds, no-show wording · L3-10 (M) over-20 off · L3-11 (M) CSV off · L3-12 (M) early leavers · L3-13 (M) owner `worker` only · L3-14 (M) temporary proctors off · L3-15 (M) trial banner · L3-16 (M) walk-in method label · L3-17 (M) no conformance claim · L3-18 (M) screenshots · L3-20 (L) overdue copy · §4.2 copy. Also P-66 (3) declined walk-in.

## Done when

- `pnpm check` and CI pass, including a11y and viewports on every new screen and state.
- Each screen is tested against the mock server for every error code; every small behaviour has a passing, tagged test (rule IDs assigned by the CTO before the build).
- Opus verifier (security-critical parts) and Sonnet verifier approve, recorded in `docs/verification/`.
- Legal pre-review and copy review recorded with no open High; approved text used word for word.
- Screenshots attached to the PR; visual polish re-checked once the CEO signs off the design canvas.
- `HANDOFF.md` and `docs/CHANGELOG.md` updated.

## Carried from the T2-016 build review (T-81)

- The decider's screen for a late-mark request shows only that record, and the request has a decide-by date 7 days out (Legal M3). Walk-in decisions use `attendance.amendWalkIn` (`walkIns.amend`) for an "original was absent" outcome within 21 days.
- Before testers are invited, the Needs attention items must exist or the notices that point to them must keep saying "Contact your department admin" (Legal M4). Before any callable exposes `audit.list`, it drops `reason` from `attendance.walkInRefused` and any field that adds up another unit's minutes, and Legal reviews it (Legal L5).
- Screen and error copy uses Legal's section 6.1 word for word (Legal L6).
