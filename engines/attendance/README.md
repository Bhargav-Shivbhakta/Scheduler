# Engine: attendance

## Purpose

Attendance owns check-in: a personal code the host shows in person, check-in by the assigned worker, the host's "Mark present" backup, the record of a missing check-in after the event, and the worker's way to ask for a correction. It uses Identity for roles, Booking for slot state (`findWorkerSlot`, `moveWorkerSlot`), and Audit for entries, events and disclosure records. General words only (worker, host, event, slot).

## Public interface

Only `index.ts` is public. Every input is validated; a refusal throws `AttendanceError` (`INVALID_INPUT`, `RECORD_INVALID`, `CODE_INVALID`, `RATE_LIMITED`, `NOT_ASSIGNED`, `ALREADY_CHECKED_IN`, `WINDOW_CLOSED`, `NOT_CONTESTABLE`, `ALREADY_DECIDED`, `KEY_INVALID`, `BUSY_RETRY`), or Identity's `NOT_AUTHORIZED`, or Booking's `SLOT_STATE`. Transactions come from the caller as a Booking `BookingRuntime` (one attempt per `transact`; Attendance retries contention 5 times). The key comes through `CodeKeyPort`.

| Function | What |
| --- | --- |
| `currentCode(ctx, eventPath, personId, deps)` | An event host only; from `startsAt - checkInWindow` until `endsAt` (end excluded); for a worker who holds a slot and is not yet in. Returns `{code, qr, validUntil}`. The first view creates a `pending` record with `firstCodeShownAt`. Every view is audited (`attendance.codeViewed`, no code in it). |
| `checkIn(ctx, eventPath, code, deps)` | The assigned worker only. Counts the attempt first (5 a minute, own transaction), then one transaction: window, assignment, constant-time code compare (current window plus 10 s of the last one; old key accepted for 70 s after a rotation), slot to `checked_in` through Booking, record, audit entry, `attendance.checkedIn`. A repeat returns the first check-in. |
| `hostConfirm(ctx, eventPath, personIds, reasonCode, deps)` | "Mark present": event host, from window open until 24 h after the end, 1 to 40 people in one transaction, fixed reason (`device_problem`, `code_not_working`, `no_device`, `other`). Also puts right a recorded missing check-in (slot `no_show` back to `checked_in`). Emits `attendance.checkedIn` with method `host` (the worker's notice). |
| `recordNoCheckIn(runtime, eventPath, personId)` | One worker, 15 minutes after the end: slot to `no_show`, record `no_check_in`, audit, `attendance.noShow` (the worker's notice). Skips anyone present or already recorded. |
| `closeOutAttendance(source, runtime, now, log?)` | The job (`CLOSE_OUT_SCHEDULE`, every 5 minutes): events that ended 15 min to 24 h ago, workers still `assigned`; one transaction per worker; a failure never stops the rest; reports `truncated` at 20 pages. `CloseOutSource` is the platform port (`endedEvents`, `holders`). |
| `contest(ctx, checkinPath, reasonCode, deps)` | The person the record is about, within 21 days of the record, once. Sets a decide-by date (14 days). Emits `attendance.contested`. |
| `correct(ctx, checkinPath, outcome, reasonCode, deps)` | A unit admin who is not the worker. `present` moves the slot back to `checked_in` and the record to present (method `correction`); `upheld` keeps it. One decision. Emits `attendance.corrected` (Hours and Reporting update from it). |
| `readEventCheckins(ctx, eventPath, scope)` / `unwrapRead` | The only way a unit admin reads check-ins (T-41): one event, at most 100, a `school_official` disclosure naming each person, `read.denied` logged for a refusal. Rows include `confirmedBy` so host patterns are visible. |
| `parseQrPayload(text)` | Reads the QR text `checkin:v1:{eventId}:{code}` (no person ID). |

## Events emitted

`attendance.checkedIn` (method `code` or `host`), `attendance.noShow`, `attendance.contested`, `attendance.corrected`. Category `attendance`; the allow-list is `allowAttendanceField` (IDs, paths, states, methods; reason codes go in the entry's `reason`). Notifications must send the worker's notices from `attendance.noShow` (required, cannot be muted) and from `attendance.checkedIn` with method `host`.

## Data owned

`orgs/{o}/units/{u}/checkins/{eventId}_{personId}` (status `pending` / `present` / `no_check_in`, method, times, `hostIds`, `confirmedBy`, reason code, `firstCodeShownAt`, `contest`, `correction`; `updatedBy: 'system'`) and `orgs/{o}/rateLimits/{personId}_checkin` (instants only). Reads the event, the unit policy (`checkInWindow`), and, through Booking, the worker's booking record and slot. Writes slot state only through Booking.

## Invariants

- No code, key, attempted code, location, IP address, device or image is stored, logged, audited, emitted or put in an error. The QR payload has the event ID and the code only.
- The key comes from Secret Manager through `CodeKeyPort` (at least 32 bytes; a rotation needs a different key ID and the rotation instant).
- Wording is neutral: "No check-in recorded". A missing check-in is information for the university; no function reads it for eligibility, claim order, holds, removal, roster or hiring, and nothing here feeds a score (P-30).
- Reason codes are fixed lists; none refers to an accommodation or to health.
- One transaction per state change; the slot, the record, the audit entry and the event commit together. Reruns change nothing twice.
- Every list is bounded (40 people per call, 100 rows per admin read, 100 events per page).

## Rule status

Implemented: R-CHK-002, R-CHK-004, R-CHK-005, R-CHK-007, R-CHK-008, R-CHK-009, R-CHK-011, R-CHK-012, R-CHK-013, R-CHK-014, R-CHK-015, R-CHK-017.

Stay `designed`, and why:
- R-CHK-003, R-CHK-006: `verify_by` lists a rules test, but no Firestore rule can prove "only the host can ask for a code" or "another worker's code is rejected"; the unit and integration tests exist. The catalog needs a `verify_by` change (CTO).
- R-CHK-010: `verify_by` lists e2e (the host screen); the engine part is proven.
- R-CHK-001: the host's screen listing assigned workers (T3 screens).
- R-CHK-016: effort budget; needs the screens.
- R-CHK-018: the rule text still says the unit admin reads check-ins; T-41 says only through the audited function. The Firestore rule and its rules test follow T-41; the catalog text needs the CTO's decision.

## Behaviours without a rule ID (listed, not tagged)

Needs IDs from the CTO: hosts confirm until 24 h after the end; the job runs 15 min after the end; the worker is told (event) before and after; contest within 21 days; admin who is not the worker decides; hours update from `attendance.corrected`; no function reads a missing check-in for eligibility, claim order, holds, removal, roster or hiring; no-show counts are not shown to hosts beyond their own event; fixed reason codes with none about accommodation or health; admins read check-ins only through the audited function; no location, address, device or image; the QR payload has no person ID; `firstCodeShownAt`; retention category `attendance`.

## Known gaps

- The 21-day contest window, 24-hour confirm window, 15-minute close-out delay and 14-day decide-by date are constants in `types.ts`, not organization settings; the data model has no field for them yet.
- `no_show` to `checked_in` is a new move in the slot table (Booking); the design pack diagram still shows nine moves.
- The close-out job rereads events that ended in the last 24 hours on every run (reads only, no writes); fine at pilot size, revisit with a done-marker at scale.
- The emulator and rules tests run in CI only.
