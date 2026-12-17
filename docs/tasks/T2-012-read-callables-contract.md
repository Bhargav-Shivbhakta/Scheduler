# T2-012 — Read callables: the contract the worker screens expect

- **Owner:** CTO (spec of T2-012 to follow)
- **Source:** `apps/web/src/api/types.ts` (`Contracts`) at the round-3 commit of T3-001, checked against the engine sources on this branch (Booking, Attendance, Hours) and `engines/notifications/devices.ts` on `phase2/t2-010-notifications`. T-47 lists the read callables the screens need; this file records exactly what the screens send and read, and where that conflicts with the engines. The engines are not changed by T3-001.
- **Status:** settled by T2-012 (decisions T-76 and T-80; sign-in and App Check come with T2-017 through the one seam in `apps/web/src/auth/seam.ts`). The server now implements this contract; the web app reaches it through `apps/web/src/api/http/` (`VITE_API_MODE=http`) and still has a mock for tests.

Every callable takes full resource paths, checks organization, unit, role and ownership, and writes its audit entry and events in the same transaction (CLAUDE.md). Errors are the fixed codes in `apps/web/src/api/errors.ts`; the screens show a fixed sentence per code and never the raw code.

## Conflicts to settle first

| # | Callable | The screens send or read | The engine has | Decision needed in T2-012 |
| --- | --- | --- | --- | --- |
| 1 | `slots.claim` | `{ eventPath, overCap?, notEnrolledConfirmed? }` | `claimAny(ctx, eventPath, runtime)` takes **no options** | The over-20 confirmation belongs to the over-cap request path (T2-008), and the "not enrolled" Yes (P-42) needs a home (kept only for that course and term). Either the callable runs those steps before `claimAny`, or the screens call separate callables. The screens can follow either; say which. |
| 2 | `attendance.contest` | `{ checkinPath, reason }`; `reason` is one of `CONTEST_REASONS` | `contest(ctx, checkinPath, reasonCode, deps)` returns the `CheckinDoc` | Matches. The callable should return `{ checkinPath }` or the screens will read `contest.decideBy` from the document; say which. The worker sentences for `NOT_CONTESTABLE` and `WINDOW_CLOSED` now exist in `strings.json` (T-65). |
| 3 | `attendance.checkIn` | reads `checkedInAt` | `CheckinResult` has `at: string \| null` (plus `checkinPath`, `status`, `method`, `existing`) | Rename on one side. The screens treat `at === null` as "not checked in". |
| 4 | `hours.mine` | `{}` (this week) and reads a per-unit breakdown with unit names, grading, proctoring and a total | `readOwnWeek(ctx, weekKey, deps)` **needs a `weekKey`** and returns the raw ledger (`OwnWeek`), with no unit names or totals | The callable computes the current `weekKey` in the organization's time zone and maps the ledger to the per-unit view. |
| 5 | `devices.register` | `{ token }`, sent again on every start (Legal L10-9) | `registerDevice` accepts tokens matching `^[A-Za-z0-9_:.-]{20,4096}$` | The mock token `mock-fcm-token` is 14 characters, so it would be refused; real FCM tokens pass. |

## The callables

| Callable | Caller | Input | Output the screens read | Owning engine |
| --- | --- | --- | --- | --- |
| `slots.listOpen` | worker | none | `units[]` (the worker's own units only), `exams[]` (title, course code, unit, times, location with `mapUrl`, slots left, eligibility reason), `surveysEnabled`, `pendingSurveys` | Booking read over the worker's units (new) |
| `slots.listMine` | worker | none | `slots[]` (state, times, location, `lateFrom`, optional `request`, `move`, `change`, `noCheckin {confirmBy, contestBy, checkinPath}`), `outcomes[]` (approved, declined, expired) | Booking, Hours (T2-008 requests), Calendar (changes) |
| `slots.claim` | worker | see conflict 1 | `slotPath`, `state` (`assigned` or `requested`), `existing`, `expiresAt?` | Booking `claimAny`; over-cap request from T2-008 |
| `slots.drop` | assignee, or the requester withdrawing | `{ slotPath }` | `{ slotPath, late }` | Booking `releaseSlot` |
| `slots.resolveMove` | worker | `{ slotPath, choice: 'release' }` or `{ slotPath, choice: 'keep', overCap }` | `{ slotPath, state: 'released' \| 'requested' }` | T2-008 (new) |
| `slots.hold` | worker with a pending survey | `{ slotPath }` | `{ holdUntil }` | Booking `holdSlot` |
| `busy.list` / `busy.add` / `busy.remove` | worker (own) | none / interval or weekly pattern / `{ id }` | blocks; `overlapsHeldSlot` on add | Calendar |
| `attendance.checkIn` | assignee | `{ eventPath, code }` | see conflict 3 | Attendance |
| `attendance.contest` | the person the record is about | `{ checkinPath, reason }` | see conflict 2 | Attendance |
| `hours.mine` | self | none | see conflict 4 | Hours |
| `prefs.get` / `prefs.update` | self | none / `{ muted[] }` (optional types only) | `{ muted[], calendarFeedActive }` | Notifications |
| `calendar.rotateToken` / `calendar.revoke` | self | none | `{ url }` (shown once) / `{ revoked: true }` | Calendar |
| `devices.register` | self | `{ token }` | `{ registered: true }` | Notifications |

## The change-notice page (Legal R2-7)

`MySlot.change.noticeUrl` opens the change notice for an exam whose time or room changed. The page requires sign-in; it shows only that exam's details, and only to that exam's own hosts and its registered ISAs; and its address carries no token and no person ID. T2-012 or the notice task builds it to that rule.

## Rules the callables must keep for the screens to stay correct

- The over-20 confirmation carries `confirmationTextVersion` (`worker-v1`); the server refuses a version it does not know (Legal C-13).
- The check-in QR carries `checkin:v1:<eventId>:<code>` (T-57); the callable still receives only `{ eventPath, code }`.
- A refused sign-in is one answer for every account (P-44); `NOT_ON_ROSTER` and `WRONG_ACCOUNT` reveal nothing about other accounts.
- `slots.listOpen` and `hours.mine` return only the caller's own units and numbers.
- `attendance.contest` accepts only `was_present`, `host_did_not_confirm`, `code_problem` and `other`; never free text.
- **Server time for the device clock (P-56, T-67).** Every callable answer carries the HTTP `Date` header and sends `Access-Control-Expose-Headers: Date`; without it a browser on another origin cannot read `Date` and the app applies no clock correction. Answers are `Cache-Control: no-store` and carry no `Age`; the app ignores any answer whose `Age` is above 0. The app applies at most ±10 minutes of correction and logs a larger gap once without applying it.
