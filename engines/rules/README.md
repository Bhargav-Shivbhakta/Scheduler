# Engine: rules

## Purpose

Rules: pure policy functions (required slot count, eligibility, lock time) with no storage of their own.

## Public interface

Only `index.ts` is public; nothing else in this folder may be imported from outside the engine.
Everything here is a pure function: no I/O, no clock (callers pass `now`), no Firebase. Instants are epoch milliseconds (UTC), durations are whole minutes, and the organization's time zone is passed in where a local day or week matters.

- Policy: `DEFAULT_UNIT_POLICY`, `DEFAULT_ORG_POLICY`, `validateUnitPolicy`, `updateUnitPolicy`, `validateOrgPolicy`, `updateOrgPolicy` (typed `RulesError` with code `INVALID_INPUT`).
- `requiredSlots(headcount, roomCount, extraRequested, policy)`: max(tier, one per room) + extra.
- `creditMinutesFor(startsAt, endsAt, policy)`: length + 2 x buffer, rounded up to `roundToMinutes`.
- `lockTimeFor(startsAt, now, policy)`: `{ lockAt, shortNotice }`; a start in the past is rejected.
- `weekKeyFor(instant, timeZone)`: ISO week key `YYYY-Www` in the organization's time zone.
- `checkEligibility(input)`: `{ ok: true, needsOverCapRequest }` or `{ ok: false, reason }` with reason one of EVENT_CHANGING, EVENT_NOT_LOCKED, EVENT_STARTED, SLOT_NOT_OPEN, HOLD_BY_OTHER, NOT_MEMBER, ENROLLED_IN_OFFERING, TIME_CONFLICT, WEEKLY_CAP, DAILY_CAP, HOUR_CAP_HARD, SURVEY_PENDING. `mode: 'approval'` re-runs every check except the soft hour limit. Busy times are `once` intervals or `weekly` patterns (ISO weekday, minutes after local midnight), expanded only for the event's own local date(s).
- `checkDrop(input)`: allowed, or EVENT_STARTED / EVENT_CHANGING / NOT_ASSIGNEE, plus `late`.
- `checkHold(input)`: allowed with `holdUntil` (2 minutes), or `HOLD_NOT_ALLOWED` with a reason (no pending survey, outside the 72-hour window, already holding, 3 per day).
- `decideOverCap(input)`: the lowered grading allocation for the week, or a refusal.

Design pack names `getPolicy(unitPath)` and a path-based `checkEligibility(booking, slot, policy)`; reading policy documents belongs to the callers (Booking, Calendar), which pass plain values in.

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
