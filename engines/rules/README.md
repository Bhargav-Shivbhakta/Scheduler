# Engine: rules

## Purpose

Rules: pure policy functions (required slot count, eligibility, lock time) with no storage of their own.

## Public interface

Only `index.ts` is public; nothing else in this folder may be imported from outside the engine.
Everything here is a pure function: no I/O, no clock (callers pass `now`), no Firebase. Instants are epoch milliseconds (UTC), durations are whole minutes, and the organization's time zone is passed in where a local day or week matters.

- Policy: `DEFAULT_UNIT_POLICY`, `DEFAULT_ORG_POLICY`, `validateUnitPolicy`, `updateUnitPolicy`, `validateOrgPolicy`, `updateOrgPolicy` (typed `RulesError` with code `INVALID_INPUT`).
- `requiredSlots(headcount, roomCount, extraRequested, policy)`: max(tier, one per room) + extra.
- `creditMinutesFor(startsAt, endsAt, policy)`: length + 2 x buffer, rounded up to `roundToMinutes`.
- `lockTimeFor(startsAt, now, policy)`: `{ lockAt, shortNotice }` with `shortNotice = lockAt <= now` (T-28); a start in the past is rejected.
- `validateBusyBlock(block)` (T-17 shape) and the time-zone helpers `zonedToUtc`, `isoWeekday`, `addDays` are exported for Calendar (T2-005); no logic changed.
- `weekKeyFor(instant, timeZone)`: ISO week key `YYYY-Www` in the organization's time zone.
- `checkEligibility(input)`: `{ ok: true, needsOverCapRequest }` or `{ ok: false, reason }` with reason one of EVENT_CHANGING, EVENT_NOT_LOCKED, EVENT_STARTED, SLOT_NOT_OPEN, HOLD_BY_OTHER, NOT_MEMBER, ENROLLED_IN_OFFERING, TIME_CONFLICT, WEEKLY_CAP, DAILY_CAP, HOUR_CAP_HARD, SURVEY_PENDING. `mode: 'approval'` re-runs every check except the soft hour limit. Busy times are `once` intervals or `weekly` patterns (ISO weekday, minutes after local midnight), expanded only for the event's own local date(s).
- `checkDrop(input)`: allowed, or EVENT_STARTED / EVENT_CHANGING / NOT_ASSIGNEE, plus `late`.
- `checkHold(input)`: allowed with `holdUntil` (2 minutes), or `HOLD_NOT_ALLOWED` with a reason (no pending survey, outside the 72-hour window, already holding, 3 per day).
- `decideOverCap(input)`: the lowered grading allocation for the week, or a refusal.

Design pack names `getPolicy(unitPath)` and a path-based `checkEligibility(booking, slot, policy)`; reading policy documents belongs to the callers (Booking, Calendar), which pass plain values in.

## Input validation (fail closed)

`checkEligibility`, `checkDrop`, `checkHold` and `decideOverCap` validate every input first. Numbers must be safe non-negative whole numbers, instants must be finite, slots and events must end after they start (and span at most 14 days), policies go through their validators, and busy blocks must match the shape in decision T-17. Anything else throws `RulesError` with code `INVALID_INPUT`. There are no silent defaults: a missing ledger field, cap or `pendingSurveyCount` throws. The only optional inputs are `surveysEnabled` (undefined means off), `mode`, and `hourCeilingMinutes` (default 1200).

`validateOrgPolicy(input, ceilingMinutes = 1200)` rejects soft or hard limits above the ceiling and requires hard <= soft. This engine has no roles: the caller supplies the ceiling, only the platform owner may raise it above 1200, and the caller audits each change (T-20). `workweekStartDay` (1 to 7, default 1) drives `weekKeyFor` and the weekly cap.

Conflicts use the paid buffer (T-18, amended): busy blocks conflict with the slot widened by the unit buffer on both sides, and every assignment occupies [start - buffer, end + buffer] using its own unit buffer (`bufferMinutes` on the assignment, else the slot's unit buffer), so two assignments conflict when the gap between them is under the sum of their buffers. A local time inside the spring-forward gap (02:30 on the jump day) maps to 01:30, the earlier wall time. `API_CODE_FOR_REASON` maps each flat reason to its API error (T-17, amended): EVENT_STARTED, EVENT_CHANGING and HOUR_CAP_HARD keep their own codes.

Time zone (R-CLM-027): every function that depends on a local day or week requires an explicit IANA `timeZone` (the organization's). A missing, empty or invalid zone throws INVALID_INPUT; it is never defaulted to the process zone. The hold day key must be a real `YYYY-MM-DD` date no later than today in that zone; an earlier day counts as 0 holds (R-CLM-026). The slot's times must equal its event's times.

Hour ceiling (R-HRS-037, R-HRS-038): `checkEligibility` (`hourCeilingMinutes`) and `decideOverCap` apply the same bounds as `validateOrgPolicy`: both limits at most the ceiling (default 1200) and hard <= soft. The engine has no roles and no storage, so the CALLER reads the ceiling from the org record (only the platform owner can raise it) and passes it in; omitting it means 1200, and a ceiling below the policy's limits makes the call throw, so no claim can pass.

## Rule status notes

Rules the engine decides only in part, or whose `verify_by` needs a test kind this engine cannot supply, stay at `designed` even though `// @rule` tags remain in the code:

- R-CLM-002: `verify_by` needs a rules-test (security rules emulator); the membership check is a boolean passed in.
- R-CLM-008: only the unit admin can change caps; role checks live in `policy.update`, not here.
- R-CLM-022 and R-HRS-010: need load tests of concurrent claims across departments; this engine is pure and single-threaded.
- R-HRS-002: `verify_by` needs an e2e test of the screen message; the engine only returns `needsOverCapRequest`.
- R-HRS-034: needs a load test; the hard limit is decided here, the transactional enforcement is in Booking.
- R-EXM-009: this engine returns `shortNotice`; locking and opening slots in the same transaction is Calendar.
- R-HRS-019: this engine returns `needsOverCapRequest`; writing the request and hold is Booking.
- R-DRP-005: this engine returns `late`; recording it in the drops record is Booking.
- R-SRV-014: this engine returns `holdUntil`; treating an expired hold as open on every read is Booking.
- R-HRS-041: the ledger keyed by `workweekStartDay` is written by the Hours engine, which does not exist yet; `weekKeyFor` carries the `@rule` tag and will be reused there.
- R-STF-007: `requiredSlots` has no host input, so a test cannot show that the host is excluded; that is a Calendar and Booking property.

## Events emitted

`policy.changed`

## Data owned

`orgs/{o}/policy/current`, `orgs/{o}/units/{u}/policies/current` (policy documents; the engine only reads them)

## Invariants

- Every function takes full resource paths, checks that the path's organization and unit match `ctx`, then checks the role.
- Every function returns a result or a typed error, never an untyped exception.
- Functions that change state write their audit entry, domain events and outbox messages in the same transaction (`tx`).
- Other engines read this engine's data only through its public interface or its domain events.
- Durations are whole minutes and times are UTC.
- Dependency direction: apps (composition roots such as `apps/functions`) wire engines to `platform/` adapters; engines import `platform/` only; `platform/` imports nothing of ours.
- No engine imports a pack or the app shell; only general words (organization, unit, event, slot, worker, host) appear here.

Source: `docs/architecture/system-design-pack.md` (Engine interfaces, Firestore data model).
