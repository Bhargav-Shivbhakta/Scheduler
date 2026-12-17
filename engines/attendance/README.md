# Engine: attendance

## Purpose

Attendance owns check-in: a personal code the host shows in person, check-in by the assigned worker, the host's "Mark present" backup, the record of a missing check-in after the event, and the worker's way to ask for a correction. It uses Identity for roles, Booking for slot state (`findWorkerSlot`, `moveWorkerSlot`), and Audit for entries, events and disclosure records. General words only (worker, host, event, slot).

## Public interface

Only `index.ts` is public. Every input is validated; a refusal throws `AttendanceError` (`INVALID_INPUT`, `RECORD_INVALID`, `CODE_INVALID`, `RATE_LIMITED`, `NOT_ASSIGNED`, `ALREADY_CHECKED_IN`, `WINDOW_CLOSED`, `NOT_CONTESTABLE`, `ALREADY_DECIDED`, `KEY_INVALID`, `BUSY_RETRY`), or Identity's `NOT_AUTHORIZED`, or Booking's `SLOT_STATE`. Transactions come from the caller as a Booking `BookingRuntime` (one attempt per `transact`; Attendance retries contention 5 times). The key comes through `CodeKeyPort`.

| Function | What |
| --- | --- |
| `currentCode(ctx, eventPath, personId, deps)` | An event host only, never for their own record (`NOT_AUTHORIZED`, even if they also hold a slot); from `startsAt - checkInWindow` until `endsAt` (end excluded); for a worker who holds a slot and is not yet in. Returns `{code, qr, validUntil}`. The first view creates a `pending` record with `firstCodeShownAt`. Every view is audited (`attendance.codeViewed`, no code in it). |
| `checkIn(ctx, eventPath, code, deps)` | The assigned worker only. Counts the attempt first (5 a minute, own transaction), then one transaction: window, assignment, constant-time code compare (current window plus 10 s of the last one; old key accepted for 70 s after a rotation), slot to `checked_in` through Booking, record, audit entry, `attendance.checkedIn`. A repeat returns the first check-in. |
| `hostConfirm(ctx, eventPath, personIds, reasonCode, deps)` | "Mark present": event host, only on `locked` or `completed` events (else `WINDOW_CLOSED`), from window open until 24 h after the end, 1 to 40 people in one transaction, never including the host themself (the whole call is refused), and refused with `CORRECTION_DECIDED` for a record an admin has already decided (T-48), fixed reason (`device_problem`, `code_not_working`, `no_device`, `other`). Also puts right a recorded missing check-in (slot `no_show` back to `checked_in`). An open contest on the record is closed as `moot` (`outcome: moot`, `reasonCode: host_confirmed`, `decidedBy` the host). Emits `attendance.checkedIn` with method `host` (the worker's notice). |
| `recordNoCheckIn(runtime, eventPath, personId)` | One worker, 15 minutes after the end: slot to `no_show`, record `no_check_in`, audit, `attendance.noShow` (the worker's notice). Skips anyone present or already recorded. The `attendance.noShow` event carries `confirmUntil` (end + 24 h) and `contestUntil` (record + 21 days) for the worker's notice. |
| `closeOutAttendance(source, runtime, now, log?)` | The job (`CLOSE_OUT_SCHEDULE`, every 5 minutes): every worker still `assigned` on a slot that ended 15 minutes or more ago, with no look-back limit, so a missed run or outage is caught up later; read in pages of 100 (never capped at 40), at most 20 pages a run (`truncated` says more is left for the next run); one transaction per worker; a failure never stops the rest and is counted on the slot (`closeOutAttempts`); at the third the slot is flagged `closeOutBlocked`, left out of the sweep query and logged (`close-out: row blocked`), and every run logs `close-out: rows blocked` with the count for alerting (T-48); idempotent (anyone already recorded or present is skipped). `CloseOutSource` (`dueWorkers`, `blockedCount`) is the platform port; the real one is a collection-group query on slots `(state, closeOutBlocked == false, endsAt)`. `closeOutBlocked` is required on every slot (Booking `parseSlot` rejects a slot without it; `false` on creation, T-50). A row the job can never finish (booking record does not match the slot, or the record is settled while the slot is still `assigned`) counts toward the three attempts like a failure; a row not yet due, or whose slot already moved on, is skipped and not counted. Returns `{checked, recorded, failed, blocked, truncated}`. |
| `contest(ctx, checkinPath, reasonCode, deps)` | The person the record is about, within 21 days of the record, once. Sets a decide-by date (14 days). Emits `attendance.contested` (with `decideBy`). |
| `correct(ctx, checkinPath, outcome, reasonCode, deps)` | A unit admin who is neither the worker nor a host of that event; if no such unit admin exists, the organization admin (refused while another eligible unit admin exists). Only while the record still says no check-in (else `NOT_CONTESTABLE`; a host confirmation closed it as `moot`). `present` moves the slot back to `checked_in` and the record to present (method `correction`); `upheld` keeps it. One decision. Emits `attendance.corrected` (Hours and Reporting update from it). |
| `readEventCheckins(ctx, eventPath, scope)` / `unwrapRead` | The only way a unit admin reads check-ins (T-41): one event, at most 100, a `school_official` disclosure naming each person, `read.denied` logged for a refusal. Rows include `confirmedBy` so host patterns are visible. |
| `parseQrPayload(text)` | Reads the QR text `checkin:v1:{eventId}:{code}` (no person ID). |

## Events emitted

`attendance.checkedIn` (method `code` or `host`), `attendance.noShow`, `attendance.contested`, `attendance.corrected`. Category `attendance`; the allow-list is `allowAttendanceField` (IDs, paths, states, methods; reason codes go in the entry's `reason`). Notifications must send the worker's notices from `attendance.noShow` (required, cannot be muted) and from `attendance.checkedIn` with method `host`.

## Data owned

`orgs/{o}/units/{u}/checkins/{eventId}_{personId}` (status `pending` / `present` / `no_check_in`, method, times, `hostIds`, `confirmedBy`, reason code, `firstCodeShownAt`, `contest`, `correction`; `updatedBy: 'system'`) and `orgs/{o}/rateLimits/{personId}_checkin` (instants only). Reads the event, the unit policy (`checkInWindow`), and, through Booking, the worker's booking record and slot. Writes slot state only through Booking.

## Invariants

- No code, key, attempted code, location, IP address, device or image is stored, logged, audited, emitted or put in an error. The QR payload has the event ID and the code only.
- The key comes from Secret Manager through `CodeKeyPort` (at least 32 bytes; a rotation needs a different key ID and the rotation instant; a `rotatedAt` more than 2 minutes in the future is refused).
- Wording is neutral: "No check-in recorded". A missing check-in is information for the university; no function reads it for eligibility, claim order, holds, removal, roster or hiring, and nothing here feeds a score (P-30).
- Reason codes are fixed lists; none refers to an accommodation or to health.
- One transaction per state change; the slot, the record, the audit entry and the event commit together. Reruns change nothing twice.
- Every list is bounded (40 people per call, 100 rows per admin read, 100 events per page).

## Rule status

Implemented: R-CHK-002, R-CHK-003, R-CHK-004, R-CHK-005, R-CHK-006, R-CHK-007, R-CHK-008, R-CHK-009, R-CHK-011, R-CHK-012, R-CHK-013, R-CHK-014, R-CHK-015, R-CHK-017, R-CHK-018, R-CHK-019, R-CHK-022. The R-CHK-019 scan covers engines, `packs/`, `apps/web` and the other functions, for `no_check_in`, `/checkins`, this engine's package and the `no_show` slot state (allow-listed: Booking's lifecycle files and the Rules engine's eligibility types).

Stay `designed`, and why:
- R-CHK-020 (notice with the 24 h host-confirm route and the 21-day contest route): the engine emits `attendance.noShow` with `confirmUntil` and `contestUntil`; the notice itself, its template and delivery belong to Notifications and are not built yet.
- R-CHK-021 (decide-by reminder and hours update): the decider rule and the correction flow are built and tested here; the reminder belongs to Notifications and the hours update to Reporting, neither built yet (T-44).
- R-CHK-010: `verify_by` lists e2e (the host screen); the engine part, including self-refusal for a host who is also a worker, is proven.
- R-CHK-001: the host's screen listing assigned workers (T3 screens).
- R-CHK-016: effort budget; needs the screens.

## Behaviours without a rule ID (listed, not tagged)

Needs IDs from the CTO: hosts confirm until 24 h after the end; the job runs 15 min after the end; the worker is told (event) before and after; contest within 21 days; admin who is not the worker decides; hours update from `attendance.corrected`; no function reads a missing check-in for eligibility, claim order, holds, removal, roster or hiring; no-show counts are not shown to hosts beyond their own event; fixed reason codes with none about accommodation or health; admins read check-ins only through the audited function; no location, address, device or image; the QR payload has no person ID; `firstCodeShownAt`; retention category `attendance`.

## Known gaps

- The 21-day contest window, 24-hour confirm window, 15-minute close-out delay and 14-day decide-by date are constants in `types.ts`, not organization settings; the data model has no field for them yet.
- `no_show` to `checked_in` is a new move in the slot table (Booking, T-42); the design pack and diagram now list it (T-44).
- The org-admin fallback scans at most 500 memberships for another eligible unit admin; a unit with more is refused with `DECIDER_UNKNOWN` (T-48) until the identity engine offers an indexed query.
- The emulator and rules tests run in CI only.

## T2-016 changes (decision T-79)

- The window: `window.ts` holds `checkinWindows/{eventId}` (opens at start − 15, closes at `min(start + 10, end)`, one 10-minute extension by a host, `extend.ts`); `requireOpen` gives `CHECKIN_NOT_OPEN` or `CHECKIN_CLOSED` (R-CHK-030, R-CHK-031). `open-job.ts` tells the hosts once (R-CHK-032).
- The close-out (`no-check-in.ts`, every minute on `checkInClosesAt`) records no-shows only when check-in ran (a code shown, or Mark present inside the window); otherwise the record is `not_run`, the slot `unconfirmed` and the minutes stay (R-CHK-033, R-CHK-034). `confirm-not-run.ts` settles it (host until end + 24 h, unit admin until close + 21 days).
- `late.ts` and `late-contest.ts`: a record only, never in an audit entry or event, once-only correction (R-CHK-035, R-CHK-041). `admin-reads.ts` returns `afterStartAt` only when the summary asks for it (R-CHK-045).
- `undo.ts`: Mark present undo, 10 s + 2 s grace (R-CHK-036).
- Walk-ins: `walk-in-search.ts`, `walk-in-request.ts`, `walk-in-decide.ts`, `walk-in-expire.ts`, `substitution.ts` (R-CHK-037..039, R-CHK-043).
- Retired: R-CHK-001, R-CHK-002 (R-CHK-030), R-CHK-015 (R-CHK-033); `CLOSE_OUT_DELAY_MS` is gone.
- Designed, not built: R-CHK-042 (the Needs-attention item, T2-015 reads `attendance.markOnlyRun`, `notHereReported`, `walkInRefused`); the `#orig` credit after correcting a substituted record (`correct` refuses it with `NOT_CONTESTABLE`); the T2-014 access-window check for walk-ins.
- An undone Mark present is not a mark (T-81): `undo-run.ts` clears `firstHostConfirmAt`, or moves it to the earliest confirmation still standing, so the event becomes "not run". `walk-in-amend.ts` (R-CHK-049), `own-reads.ts` `readOwnWalkIns` (the walk-in's own "Walk-in not approved" row) and the 7-day decide-by of a late-mark request are T-81 too.
