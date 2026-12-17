# T2-016 — Attendance changes (automatic window, late, not run, undo, walk-ins, no-show minutes)

- **Owner:** CTO (spec)
- **Builder:** Development team (Claude Sonnet), on `phase2/t2-016-attendance-changes`
- **Verifier:** fresh Opus session (check-in codes and hours are security-critical in CLAUDE.md)
- **Legal:** pre-review of this spec before the build (P-55, P-56, P-59 ask for it), then a full review; an open High blocks the merge
- **Status:** built 2026-12-17 on `phase2/t2-016-attendance-changes` (decision T-79), awaiting fresh-session Opus verification and Legal's as-built review; specified 2026-12-17; Legal's pre-review (`docs/legal/reviews/2026-12-17-T2-014-015-016-spec-prereview.md`) folded in 2026-12-17 (T-72); ready to build

## Goal

Check-in runs by itself on a short, server-enforced window. The window opens at start − 15 min and closes at start + 10 min, with one 10-minute extension (P-56). "Late" is kept as a record only (P-55 (3), P-30). An exam where no code was ever shown is marked "Check-in not run" rather than turning everyone into a no-show (P-57). No-show minutes leave the 20-hour week at once and come back on correction (P-52). A mistaken Mark present can be undone for 10 s (P-54). A walk-in substitute can be recorded and approved by the coordinator (P-59).

## Sources

- Decisions: P-21, P-30, P-52, P-54, P-55, P-56, P-57, P-59, P-66, T-72, T-69 (the T3-002 rulings this spec follows), T-36, T-42, T-44, T-48, T-50, T-55, T-60, T-66, T-67
- Feature register `docs/product/feature-details.md`: sections 9–13 (CI-, PC-, MP-, NS-, HR- rows) and the 2026-12-17 addendum
- Design pack: flow 7, the slot lifecycle, `checkins`, engine interfaces (Attendance, Booking, Hours, Reporting)
- Code: `engines/attendance` (`load.ts` window, `close-out.ts`, `host-confirm.ts`, `current-code.ts`), `engines/booking/set-attendance.ts`, `engines/hours` (`addWork`, `removeWork`), `engines/reporting/summary.ts`, `apps/functions/src/attendance-summary-facts.ts`, `engines/notifications/handlers-attendance.ts`
- `docs/process/build-checklist.md`, every item (especially 5, 7–13, 24, 25, 28, 31, 54, 55)

## Step 0: documents first (CTO, before the build)

`plan-and-spec.md` (Check-in section: "From 30 minutes before the exam until it ends", "no-show") and design-pack flow 7 still describe the old window. The CTO updates both to P-55..P-59, with a CHANGELOG line, before any code. CLAUDE.md: product rules live only in plan-and-spec. Note: P-55 and P-56 say they replace "R-CHK-003's timing". R-CHK-003 has no timing in it. The timing is in R-CHK-001 and R-CHK-002, which this task retires (**CTO to confirm**).

## Exact behaviour

### 1. The window (P-56 (1), (2), (5))
- Times are UTC epoch ms; every length is real elapsed minutes, so a window across a DST change keeps its length.
- `opensAt = startsAt − 15 min`. `closesAt = min(startsAt + 10 min, endsAt)`.
- Constants `CHECKIN_OPEN_BEFORE_MIN = 15`, `CHECKIN_CLOSE_AFTER_MIN = 10` and `CHECKIN_EXTENSION_MIN = 10` live in `engines/attendance/types.ts`. Unit policy `checkInWindow` must now equal 15. Validation refuses any other value (RECORD_INVALID). Calendar's freeze (T-36, R-EXM-037) reads the same field, so the freeze moves from start − 30 to start − 15 (**CTO to confirm**). Seeds and fixtures change from 30 to 15.
- New Attendance document `orgs/{o}/units/{u}/checkinWindows/{eventId}`:
  - `opensAt`, `closesAt`, `extended` (bool), `extendedAt`, `firstCodeShownAt` (event level: the earliest code view for any worker), `firstHostConfirmAt`, `state` (`open` | `closed` | `not_run`)
  - `hostIds` copy, `updatedBy: 'system'`
  - Created by the first call that touches the event, or by the opening job.
- `currentCode` and `checkIn` work only when `opensAt ≤ serverNow < closesAt`. Before the open they return `CHECKIN_NOT_OPEN`, and at or after the close `CHECKIN_CLOSED`, the codes T3-002 uses. `WINDOW_CLOSED` stays for Mark present. The closing instant is exclusive and has no grace. The 10-s code grace (R-CHK-007) covers rotation only (**CTO to confirm**).
- **Extension:** `extendWindow(ctx, eventPath)`.
  - Only a host of the event may call it, only while the window is open, and only once per event, whichever co-host asks.
  - It sets `closesAt = min(startsAt + 20 min, endsAt)`.
  - It is refused with `EXTENSION_NOT_POSSIBLE` when `closesAt` already equals `endsAt`, and with `CHECKIN_CLOSED` after the close.
  - A second call, even from another co-host, gets `ALREADY_EXTENDED` with the current window (T3-002). Nothing is changed or audited twice.
  - In one transaction it updates the window document and `checkInClosesAt` on every slot of the event (through a new Booking port `setCheckInClose`, at most 100 slots, more is RECORD_INVALID). It writes the audit entry `attendance.windowExtended` and emits the same event.
- **Slot field:** every slot carries a required `checkInClosesAt` (ISO string). Booking sets it at creation and Calendar changes keep it in step. `parseSlot` rejects a slot without it (checklist 24). Write a migration for existing slots. The close-out sweep queries on it.
- **Opening job** `openCheckInWindows`:
  - It runs every minute. It selects `locked` events with `startsAt ∈ (now − 10 min, now + 15 min]` and a missing window or `openNotified == false`, in pages of 100.
  - Per event, in one transaction, it creates or marks the window and queues a required notice `checkin_open` to each host: push plus email (R-NOT-001). Push: "Check-in is open for {course} {exam}". Email body: "Check-in for {course} {exam} is open until {time} {TZ}. ISAs check in with their own code. You can extend it once by 10 minutes." It is never held by quiet hours.
  - The notice is not sent if the job first sees the event after `closesAt`.
  - The in-app pop-up and the pinned card are T3-002. This task gives them a read, `attendance.window(eventPath)`, that returns `{opensAt, closesAt, extended, state, serverNow}` to hosts and assignees of the event.

### 2. "Late" (P-55 (3), (5), P-30, T-55)
- At a successful **code** check-in, store `late: true` when `at > startsAt` and the window's `firstCodeShownAt < startsAt`. Otherwise store `false`.
- For a host or substitute method, store `late: null` (not computed). The host's tap time is not the arrival time (**CTO to confirm**).
- The event-level `firstCodeShownAt` is used, not the per-worker one. Under the per-worker field, a worker who arrives late would have their code first shown late too, so lateness could never be recorded (**CTO to confirm**).
- `late` comes **only** from the ISA's own code check-in, never from Mark present, a walk-in or a not-run confirmation (P-66 (2)). It is a record only while P-30 is off.
  - No engine reads it, so it is never used for score, claims, claim order, eligibility, caps, holds, limits, removal, hiring or discipline. The R-CHK-019 scan is extended: `late` is read nowhere in `packs/`, `apps/` or any engine except Attendance's own write and the reads below.
  - **Who sees it (P-66 (2), CEO, amending Legal L16-2):** the worker (own record, `worker.afterStart`); the event's hosts for that event only (`host.checkin.afterStart`); and the unit admins of the event's own unit, **only on that exam's row in the weekly summary** (`admin.summary.afterStart`, kept, text "Checked in at {time}, after the exam started"). Neutral style; never the word "late", a warning colour or an icon (L3-8 (b)).
  - **Nowhere else:** not to org admins or another unit's admins; not in the admin payload of `readEventCheckins`, the CSV, Needs attention, notices or any other report. No count, total, column, sort, filter or per-ISA history anywhere (L3-8 (d)). It is included in the worker's own `reports.myRecords` and in a university records request.
  - Audit entries record `late` for integrity, but no audit read for unit or org admins returns it (L16-4).
- **Correction of lateness (L16-3):** a worker may contest a record with `late: true` once, within 21 days, with fixed reason `arrived_before_start` or `other` (`worker.lateContest`). A unit admin who is not a host of the event and not the worker decides (A-5). Upheld sets `late: null` with `lateCleared: true`; audited `attendance.lateCleared`; the worker gets the `lateCleared` notice. The contest shows the decider the record only, never other lateness.

### 3. Close of the window: no check-in, or "Check-in not run" (P-56 (4), P-57, P-52)
- The close-out runs every minute. It selects `(state == assigned, closeOutBlocked == false, checkInClosesAt ≤ now)` and replaces the `endsAt + 15 min` rule; `CLOSE_OUT_DELAY_MS` is retired. The T-48 and T-50 3-failure blocking stays.
- **Check-in ran** means the window has `firstCodeShownAt` or `firstHostConfirmAt` set before `closesAt` (P-66 (1), CEO, over Legal L16-5's literal P-57 reading). Then every assignee still `assigned` is recorded as `no_check_in` ("No check-in recorded"), the slot moves to `no_show`, and `attendance.noShow` is emitted as today, plus P-52 below.
- **Mark-present-only safeguards (L16-5):** when only Mark present was used, each unmarked ISA still gets the required A-1 `attendance.noShow` notice with its correction path (Mark present by the host until `endsAt + 24 h`, contest within 21 days). When every assignee except the marked ones is a no-show, the unit admins get a Needs attention item "Check-in record to review" for the exam (T2-015). This case has its own tagged test.
- **Check-in not run** means neither is set. Then, in one transaction per worker:
  - the record status becomes `not_run`;
  - the slot moves to a new Booking state `unconfirmed`;
  - the minutes stay counted;
  - the window state becomes `not_run`.
  - It emits `attendance.notRun {eventPath}` once per event. Notifications sends the required notice `checkin_not_run`. Hosts: "Check-in didn't run for {course} {exam}, so nobody is recorded as missing. Confirm who was there by {date time TZ}." Unit admins: "Check-in didn't run for {course} {exam} in {unit}. Nobody is recorded as missing. The professor can confirm until {date time TZ}; after that it is listed for you." The notice names no worker. The worker gets no notice (L16-12) and My slots shows `worker.notRun`: "Check-in not run. Your minutes still count while your professor or coordinator confirms who was there."
- **Confirming a not-run exam:** `confirmNotRun(ctx, eventPath, personIds, outcome, reasonCode)`.
  - Allowed: hosts until `endsAt + 24 h`, matching T3-002 and the Mark present window, and unit admins of the unit (not the worker) until `closesAt + 21 days`.
  - A host answers `present` or `not_here`. `present` gives `unconfirmed → checked_in` with method `host`. Under T-69, `not_here` changes nothing: it is recorded and the item goes to the coordinator.
  - A unit admin answers `present` (method `admin_confirm`) or `not_present`, which gives `unconfirmed → no_show` with the normal no-show notice and the 21-day contest route.
  - T-69 set this as a CTO default; the **CEO may override** it.
  - After 24 h with no confirmation nothing changes automatically. The item goes on the coordinator's Needs attention list (T2-015). It never becomes a no-show by itself.
- Booking's lifecycle gains `assigned → unconfirmed`, `no_show → unconfirmed` (a walk-in after the close), `unconfirmed → checked_in` and `unconfirmed → no_show`. Changes, drops and cancels of `unconfirmed` slots are refused (checklist 12).

### 4. No-show minutes (P-52)
- New Hours functions, called by Booking inside the same transaction as the slot move:
  - `excludeWork(tx, personPath, slotPath, startsAt, reason: 'no_show', deps)` marks the entry `excluded: 'no_show'` and takes its minutes out of `workMinutes`.
  - `includeWork(...)` puts them back.
- Both are idempotent and audited (`ledger.workExcluded` and `ledger.workIncluded`, with minutes before and after).
- Neither ever changes an allocation or an over-20 approval reduction. The `excluded` entry is kept so a correction is exact. Restoring approval reductions on a no-show is **CTO to confirm**: the proposal is no.
- `includeWork` runs on every move `no_show → checked_in` (host confirm within 24 h, contest correction, Mark present after close). It ignores the soft and hard limits.
- If the week then has allocated (all units) plus work above `softWeeklyMinutes`, or work above `hardWorkWeeklyMinutes`:
  - set `overSoftLimit` on the ledger;
  - emit `ledger.overLimitAfterCorrection {personId, unitId, weekKey}`;
  - Notifications sends the slot's unit admins the required notice `review_correction_over_limit`: "Minutes were added back after a correction, and one ISA's week in {unit} is now over the weekly limit. Open Needs attention." The notice and the H-16 item tell the slot's unit admins only that one ISA's week is over the weekly limit after a correction. They never show another unit's minutes, unit names or allocations (L16-10 (a), checklist 33, as R-HRS-048).
  - The worker gets the required notice `correction_over_limit_worker`: "Minutes for {course} {exam} were added back to your week of {week}. Your week in {product} is now over the weekly limit, and your coordinator has been told. Record the time you actually worked on your HR timesheet." (L16-10 (b))
- The over-20 request flow never runs after the fact. When a slot that carries an over-20 approval reduction moves to `no_show`, the coordinator gets a Needs attention information item "Over-20 shift with no check-in recorded"; nothing changes automatically (L16-11).

### 5. Undo Mark present (P-54)
- Every `hostConfirm` writes `confirmationId` and `confirmedAt` (server time) on each record it changes, plus the prior record and slot state needed to reverse it.
- `attendance.unconfirm(ctx, checkinPath)`, as named in T3-002:
  - Only the host person who marked may call it, while `serverNow < confirmedAt + 10 s + 2 s` network grace (T-69). Otherwise it returns `UNDO_EXPIRED`.
  - It undoes one person's record. In a call for several people, each record is undone on its own.
  - In one transaction it restores each record and slot exactly: `checked_in → assigned` inside the window, or `checked_in → no_show` after the close, with `excludeWork` again. It also reopens a contest that the confirmation had made `moot`.
  - It writes the audit entry `attendance.confirmUndone`. A repeat call is a no-op.
- The worker's `checkin_by_host` notice is queued with `notBefore = confirmedAt + 15 s`. The sender drops it when the record no longer carries that `confirmationId`, so after an undo the worker is told nothing.
- After 10 s, only an admin correction with a reason code can change the record.

### 6. Walk-in substitute (P-59)
- **Candidates:** `walkInCandidates(ctx, eventPath, query)`.
  - Event host only, from the window's open until the exam ends (T-69).
  - `query` is 2 to 40 characters of a display name.
  - It returns at most 5 active workers (T-69) of the event's unit, as `{personId, displayName}`. It leaves out the event's assignees and people outside their access window (T2-014). It shows nothing about eligibility.
  - At most 10 searches per host per event (`RATE_LIMITED`, copy `errors.RATE_LIMITED` (walk-in search)). Results are display names only. Each search writes a `school_official` disclosure naming the people returned, with the query **length**, never the query text; the query is not logged (L16-7). No match: `host.walkin.noMatch` "No ISA in {unit} matches that name."
- **Request:** `requestSubstitute` takes exactly `{eventPath, absentPersonId, walkInPersonId, attested: true}` (T3-002 L3-4, L16-6).
  - Event host only, from the window's open until the exam ends, for an assignee who is not checked in.
  - After the close the original may already be `no_show`. Then the request moves the slot `no_show → unconfirmed` and calls `includeWork`, so the minutes stay with the original while the request is pending.
  - No `method` field exists. The record stores `idCheckAttested: true` only. Any other key is refused with `RECORD_INVALID`, so no RedID, ID type or other number is typed, stored, logged or shown (P-59, P-66 (4): the professor checks an SDSU ID card or another photo ID in person only).
  - In one transaction the engine runs the walk-in's full eligibility through Rules and Booking: active worker of the unit, inside the access window, not enrolled in the course, time conflicts, weekly and daily caps, soft and hard hour limits for the slot's week. The survey gate stays off (P-30). Over the soft limit is refused, because no over-20 request is possible after the fact (**CTO to confirm** that caps apply).
  - **Pass:** create `orgs/{o}/units/{u}/substitutions/{slotId}` with status `pending` and `expiresAt = now + 24 h`. The original's record becomes `substitute_pending` and the slot `unconfirmed`, so the close-out skips it. The minutes stay with the original.
  - **Fail:** `WALKIN_NOT_ELIGIBLE`. Nothing changes, and the host sees `host.walkin.refused`: "The app can't record {walkIn} for this shift. Nothing has changed for {absent}. Your department coordinator has been told." The coordinator gets a content-free notice (`walkin.refusedCoordinator`: "A walk-in in {unit} couldn't be recorded. Open Needs attention.") and a Needs attention item **'Walk-in to approve' marked 'Not eligible for this shift'**, with no reason code. The reason code is kept only in the server audit entry (category `attendance`), which no screen shows. The client and the attention item never carry it; a test asserts that no reason field leaves the server (L16-1).
  - Limits: one substitution per slot, and at most one pending substitution per walk-in.
- **Decision:** `decideSubstitution(ctx, subPath, decision, originalAbsent, reasonCode)`. `originalAbsent` is required and has no default; a missing value is `RECORD_INVALID` (L16-9).
  - A unit admin who is not the original, not the walk-in and not a host of the event decides. The org-admin fallback follows T-44 (2) and T-48 (3).
  - Fixed reason codes: `approve_covered`, `decline_not_eligible`, `decline_not_verified`, `decline_other`.
  - **Approve:** the eligibility checks are run again in the same transaction. Booking moves the slot to the walk-in: it rewrites the private assignment and both booking records, moves the slot to `checked_in` with method `substitute`, and calls Hours `removeWork` for the original and `addWork` for the walk-in (two persons, so checklist 5 holds).
    - If `originalAbsent` is true, the original gets a `no_check_in` record, flagged `substitutedBy`, with the normal notice and contest route.
    - Otherwise the original's assignment is released with reason `substituted`, with no attendance record.
    - A later correction to "present" on a substituted record gives the original their minutes back as their own ledger entry keyed `{slotPath}#orig`. Both people are then credited, and the coordinator gets the P-52 notice (**CTO to confirm**).
  - **Decline, or no decision by `expiresAt`** (the job runs every 15 minutes): the walk-in gets nothing. The original's slot stays `unconfirmed` with minutes counted and is listed for the coordinator, who resolves it with `confirmNotRun`. It never becomes a no-show by itself.
  - **Pay is decided by the university's HR process, never by the app.** The app's record is scheduled proctoring credit, not a timesheet. A decline or expiry removes nothing from the walk-in's HR timesheet. The substitution record (status `declined` or `expired`) is kept under retention category `attendance` and appears in the walk-in's own `reports.myRecords` as 'Walk-in not approved', so they can show it to HR (L16-8). The department coordinator handles the case with HR (P-66 (3)).
- Notices (Legal §6.1, word for word): the original gets `walkin.pendingOriginal`, then `walkin.coveredOriginal` (approved, not absent), A-1 `attendance.noShow` (approved, absent) or `walkin.unresolvedOriginal` (declined or expired). The walk-in gets `walkin.approved`, `walkin.declined` or `walkin.expired`. Coordinators get `walkin.toDecide`. Hosts and coordinators get content-free notices only (R-NOT-020).

### 7. Reporting
- `factOf` and `statusOf` gain these statuses:
  - `no_show` shows 0 minutes and is left out of every subtotal (P-52). After a correction the minutes come back with "Updated…" (R13-6).
  - `not_run` reads "Check-in not run", with minutes counted.
  - `substitute_pending` reads "Walk-in waiting for approval", with minutes counted for the original.
  - `substituted` reads "Covered by another ISA", 0 minutes, on the original's row. The walk-in's row has method label "Walk-in, approved by department coordinator" (supersedes L3-16).
- `changeableUntil` counts from `closesAt` instead of `endsAt + CLOSE_OUT_DELAY_MS`.
- Labels are Legal's word for word (R-RPT-016). `late` appears in Reporting only as `admin.summary.afterStart` on the exam row of the unit's own weekly summary (§2); never in the CSV, a subtotal or any other report.

### 8. Copy not quoted above (Legal review §6.1, word for word, into `strings.json`; a pack-copy test compares them)
- `worker.lateContest`: "Ask for a correction" · reasons "I was there before the exam started" / "Other reason" · help "Your department coordinator decides. You can ask once, until {date}."
- `lateCleared` notice: "Your check-in record for {course} {exam} on {date} was corrected."
- `walkin.pendingOriginal`: "Someone else was recorded at {course} {exam} on {date} in your place. Your department coordinator will decide what goes on your record. Your minutes stay counted until then."
- `walkin.coveredOriginal`: "Your shift for {course} {exam} on {date} was covered by another ISA. It is no longer on your record. Nothing else changes."
- `walkin.approved`: "Your proctoring for {course} {exam} on {date} was approved and is on your record."
- `walkin.declined`: "Your department coordinator didn't approve the record of you proctoring {course} {exam} on {date}, so it isn't on your record in {product}. {product} isn't your timesheet: record the time you actually worked on your HR timesheet, and talk to your coordinator if you have questions."
- `walkin.expired`: same as `walkin.declined`, with "wasn't decided in time" in place of "didn't approve".
- `walkin.unresolvedOriginal`: "Your record for {course} {exam} on {date} is waiting for your department coordinator to confirm. Nobody has recorded you as missing."
- `walkin.toDecide`: "A walk-in in {unit} needs your decision by {date time TZ}."
- `errors.EXTENSION_NOT_POSSIBLE`: "Check-in can't be extended past the end of the exam." · `errors.SUBSTITUTION_EXISTS`: "A walk-in has already been recorded for this shift." · `errors.WINDOW_CLOSED`: "It's too late to mark people present here. Ask your department coordinator to correct the record."
- `errors.ALREADY_EXTENDED`, `CHECKIN_NOT_OPEN`, `CHECKIN_CLOSED`, `UNDO_EXPIRED`, `RATE_LIMITED`: as the T3-002 review §4. Summary label `not_run`: "Check-in not run".

## Small behaviours

- **Expiry and timeouts:**
  - Window close is exact. Extension only while open.
  - Undo for 10 s by server time plus 2 s grace, with a 15-s notice delay.
  - Not-run confirmation: hosts until the end + 24 h, admins 21 days. Substitution decided within 24 h, then the expiry job.
  - Code rotation (60 s plus 10 s) is unchanged.
- **Empty:** an event with no assignees gets a window and the host notice, but no records. An exam shorter than 10 min closes at its end and cannot be extended. A candidate search with no match returns `[]` and the host sees `host.walkin.noMatch`.
- **Loading and offline:** every action needs a connection; nothing is queued offline. Mark present and `confirmNotRun` remain the routes after reconnecting. A screen that comes back after `closesAt` reads the window again.
- **Errors:** fixed codes `CHECKIN_NOT_OPEN`, `CHECKIN_CLOSED`, `WINDOW_CLOSED`, `ALREADY_EXTENDED`, `EXTENSION_NOT_POSSIBLE`, `UNDO_EXPIRED`, `WALKIN_NOT_ELIGIBLE`, `SUBSTITUTION_EXISTS`, `RATE_LIMITED`, `RECORD_INVALID`, `NOT_AUTHORIZED`. Each has the one sentence of Legal §6.1 (or the T3-002 review §4) in `strings.json` (checklist 41). A refusal never names a reason about another person.
- **Double taps and retries:** extension, undo, request, decision and the jobs are all idempotent. Deterministic IDs: window = eventId, substitution = slotId, `confirmationId` is returned to the client. A retried close-out changes nothing twice (checklist 8).
- **Two devices and co-hosts:** both co-hosts see the same window. The first extension wins and the second gets `ALREADY_EXTENDED`. Undo works only for the host who marked, never for a co-host. Two co-hosts requesting substitutes for the same slot: the second gets `SUBSTITUTION_EXISTS`.
- **Time zone and DST (P-56 (5)):**
  - Windows are computed in UTC ms and shown in the org zone with its abbreviation.
  - Tests cover the spring-forward and fall-back days (an exam at 01:50 local on 2027-11-07, a window across 02:00 on 2027-03-14), an exam across midnight, a device in another zone, and a device clock 5 minutes off. The server decides; the client corrects skew (T-67).
  - The not-run 24 h and the substitution 24 h are real hours.
- **Races:** a code check-in at `closesAt − 1 ms` against the close-out are serialised on the check-in document; exactly one wins and the loser re-reads. Undo against close-out: the undo restores whatever state the close-out would have produced. Substitution decision against expiry job: one transaction wins on the substitution document's version. Extension against close-out: the close-out re-reads `checkInClosesAt` in its transaction.
- **What each role sees:**
  - Worker: their own window, record, `late`, and statuses.
  - Host: their own exam's assignees, statuses and `late`, but not eligibility reasons, other exams or hours.
  - Coordinator (unit admin): the summary labels, `late` on each exam row of their own unit's summary only, Needs attention items, and substitution details for their unit, never a refusal reason.
  - Org admin: unit totals only, never `late`.
  - The platform owner sees nothing.
- **Audited:**
  - code views, window extension and opening, check-in and its `late` value;
  - Mark present, undo, not-run marking and confirmation;
  - candidate searches (disclosure with query length), substitution request, refusal code (audit only), decision and expiry; lateness contests and `attendance.lateCleared`;
  - exclude and include of minutes, and the over-limit flag.
  - Audit entries carry IDs, codes and minutes only (checklist 18).
- **Limits:** 40 people per confirm call, 100 slots per event for an extension, 5 candidates and 10 searches per host per event, 1 substitution per slot, 1 lateness contest per record, close-out pages of 100 and 20 pages a run.

## Security and privacy

- **FERPA:** check-ins, `late`, substitutions and ledgers are education records. Least access and audited reads apply (R-CHK-018, R-HRS-044, T-22 disclosures). Security rules allow `checkinWindows` reads only by hosts and assignees, and `substitutions` reads only through audited functions. No client writes anything.
- **R-PRV:** no RedID, ID number, photo, location, device or IP is stored (R-PRV-001, R-CHK-022). Reason codes are fixed lists (checklist 17). Notices to hosts and coordinators never name a worker or show hours (R-NOT-020).
- **Union (P-30, T-55):** while surveys, score and removal are off, `late`, no-shows and substitutions are records only. Any use of them needs its own decision and a Legal review. The T2-016 section of `docs/legal/labor-relations-packet.md` (Legal §5, adjusted for P-66) covers lateness, the window, walk-ins and no-show minutes.
- **Threat model:** add to it a host who records a friend as a walk-in (mitigations: the coordinator approves, the decider is not a party, everything is audited) and a host who undoes to hide a confirmation (10 s only, audited).

## Rule IDs (`docs/rules/rules.yaml`; retire, never reword)

- **Retire:**
  - R-CHK-001 and R-CHK-002, superseded by R-CHK-030 (P-56)
  - R-CHK-015, superseded by R-CHK-033 (P-56 (4), P-57)
  - R-EXM-025, superseded by R-EXM-041 (the lifecycle gains `unconfirmed`)
  - R-HRS-016, superseded by R-HRS-070 (P-52)
- **Add:**
  - R-CHK-030: window from start − 15 to min(start + 10, end), server-enforced (P-56)
  - R-CHK-031: one extension to min(start + 20, end), host only, while open (P-56)
  - R-CHK-032: host push and email at window open, once per host per event (P-56)
  - R-CHK-033: at close, no check-in recorded only when check-in ran (P-56, P-57)
  - R-CHK-034: "Check-in not run", minutes kept, confirmation, never an automatic no-show (P-57)
  - R-CHK-035: `late` rule: only from the ISA's own code check-in, record only, read by no decision, seen by the worker, the event's hosts and the own unit's summary row (P-55, P-30, T-55, P-66 (2))
  - R-CHK-036: undo within 10 s, same host, exact restore, no worker notice (P-54)
  - R-CHK-037: walk-in request with an in-person ID attestation and no ID number (P-59)
  - R-CHK-038: walk-in eligibility at request and approval; a refusal is generic to the host and the coordinator is told (P-59)
  - R-CHK-039: coordinator decision within 24 h by a non-party; hours move only on approval; the original's no-check-in only if the coordinator agrees (P-59)
  - R-CHK-040: `checkInClosesAt` is required on every slot (checklist 24)
  - R-HRS-070: ledger work equals the sum of counted (not excluded) entries (P-52)
  - R-HRS-071: exclude at once; include on correction even over the limits, flagged, coordinator told, no over-20 flow (P-52)
  - R-HRS-069: exclude and include never change allocations or approval reductions (P-52)
  - R-HRS-070: a substitution moves minutes in one transaction (P-59)
  - R-EXM-041: lifecycle with `unconfirmed`
  - R-RPT-021: no-show rows 0 minutes and outside subtotals, restored on correction (P-52)
  - R-RPT-022: labels for not run, substitute pending and covered (P-57, P-59)
  - R-RPT-023: no report or CSV shows `late`, except `admin.summary.afterStart` on the exam row of the unit's own weekly summary; no count, filter or history (P-55 (5), P-66 (2))
  - R-CHK-041: one lateness contest per record within 21 days, decided by a non-party unit admin (L16-3)
  - R-CHK-042: Mark-present-only run sends the A-1 notice to each unmarked ISA and lists the exam for the coordinator (P-66 (1), L16-5)
  - R-CHK-043: a walk-in refusal reason stays in the server audit entry only (L16-1, L3-5)
  - R-NOT-047: `checkin_open` and `checkin_not_run` content rules (P-56, P-57)
  - R-NOT-048: the host-confirm notice is delayed 15 s and dropped after an undo (P-54)
  - R-NOT-049: `review_correction_over_limit` names no one and carries no other-unit field; the worker gets `correction_over_limit_worker` (P-52, L16-10)

## Tests (each tagged with its rule ID)

1. `[R-CHK-030]` Exact boundaries: `opensAt − 1 ms` refused, `opensAt` accepted, `closesAt − 1 ms` accepted, `closesAt` refused; a 5-minute exam closes at its end. DST days, an exam across midnight, and a skewed device clock.
2. `[R-CHK-031]` Extension once; second call `ALREADY_EXTENDED`; co-host race; capped at the end; refused after close; slots' `checkInClosesAt` updated in one transaction.
3. `[R-CHK-032]` Opening job: one notice per host; job late but before close still sends; first seen after close sends nothing; rerun sends nothing twice.
4. `[R-CHK-033]`/`[R-CHK-034]`/`[R-CHK-042]` Ran (code shown) gives no-shows; ran (only Mark present) gives no-shows, the A-1 notice to each unmarked ISA and one coordinator item; not run gives `unconfirmed`, minutes kept, one notice; host present, and host not_here going to the coordinator only; admin not_present; after the end + 24 h nothing changes; admin until 21 days.
5. `[R-CHK-035]`/`[R-CHK-041]`/`[R-RPT-023]` Late true and false cases; a host-method check-in gives `null`; the R-CHK-019 scan finds no reader of `late`; the admin `readEventCheckins` payload has no `late` key; it shows on the own unit's summary row and not for another unit or an org admin; contest once, second refused, after 21 days refused, a host or the worker as decider refused, upheld clears it.
6. `[R-CHK-036]`/`[R-NOT-048]` Undo at 11.999 s accepted and at 12 s refused; other host refused; restores across close (back to `no_show` and excluded); reopens a moot contest; worker notice never sent after an undo, sent once without one.
7. `[R-CHK-037..039]`/`[R-CHK-043]`/`[R-HRS-070]` Request with an extra `redId` or `method` key refused; each eligibility failure (enrolled, hours, conflict, cap, access ended) refused with the generic host sentence and a coordinator item, and no reason field leaves the server; the 11th search for an event gives `RATE_LIMITED`; missing `originalAbsent` gives `RECORD_INVALID`; decline leaves "Walk-in not approved" in the walk-in's `myRecords`; approve with both `originalAbsent` values; decline; expiry; decider who is a party refused; a correction on a substituted record credits both.
8. `[R-CHK-040]` A slot without `checkInClosesAt` is rejected; migration fills it.
9. `[R-HRS-070..069]`/`[R-NOT-049]` Exclude and include idempotent; include over soft and over hard flags and notifies the coordinator (payload with no other-unit fields) and the worker; allocation and approval reductions untouched; all three orders of stacked exclude, include and move (checklist 11).
10. `[R-RPT-021..023]` Summary rows and subtotals for every status, CSV the same, `late` absent from every payload.
11. `[R-EXM-041]` Every new transition, and refusal of changes, drops and cancels on `unconfirmed`.
12. A poisoned row in the close-out and opening jobs does not stop the rest (checklist 25). Consumers are fed events from the real emitters (checklist 26).

## Legal required changes (folded)

From `docs/legal/reviews/2026-12-17-T2-014-015-016-spec-prereview.md`, folded 2026-12-17 (T-72):
- **High:** L16-1 (§6 Fail).
- **Medium:** L16-2 as amended by P-66 (2) (§2); L16-3 (§2); L16-5 as amended by P-66 (1), with Legal's safeguards (§3); L16-6, L16-7, L16-8 (§6); L16-10 (§4).
- **Low:** L16-4 (§2), L16-9 (§6), L16-11 (§4), L16-12 (§3); L16-13 and L16-14 went to the labour packet and the privacy notice.
- Copy: review §6.1, word for word; `admin.summary.afterStart` is kept, not withdrawn (P-66 (2)).

## Done when

- Step 0 is done: plan-and-spec and the design pack are updated and recorded.
- `pnpm check` and CI are green. Engine coverage is at least 90%, and every new rule has a tagged proving test.
- The Legal pre-review is folded in, the full review is recorded in `docs/legal/reviews/` with no open High, and the labor-relations packet has its section.
- A fresh Opus verifier approves and the result is in `docs/verification/`.
- Every Small behaviour above has a test, and the verifier checked each one.
- `docs/product/feature-details.md` rows CI-02, CI-23, PC-01, MP-07, NS-01 and NS-07 point to this task. HANDOFF and CHANGELOG are updated.
