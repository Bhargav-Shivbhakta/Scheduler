# Host (professor) callables: contract

Decision T-91, task T2-019, rule IDs `R-API-050..069`. This is the contract of every callable a professor's screens use. The server tests (`apps/functions/src/host-contract.integration.test.ts`) and the web mock tests both run every case in `host-cases.json`. When they disagree, CI fails (P-69, checklist 76).

**The server is the source of truth for the callables that already exist on main.** §2 copies their real names, shapes and codes. T3-002 adapts to them in `http/map.ts`; section 5 lists each difference from `types-host.ts`. Nothing in §2 was changed by T2-019 except the items in §4.

## 0. Conventions

- **Wire.** Every callable is an `onCall` function. The deployed name is the dotted name with a dash: `attendance.window` is `attendance-window`. The answer is the JSON the handler returns. A handler that returns nothing answers `null`.
- **Errors.** A refusal is an `HttpsError(code, message, details)`. `details` is `{ appCode, reason?, details? }`:
  - `appCode` is the typed code in this contract. It is the only thing a screen routes on.
  - `details.details` is a flat object of numbers and times, and only the keys listed per code in §3.
  - The message is a fixed sentence that never holds a code, key, record or address.
- **Callable code per `appCode`** (the HttpsError `code`, for reference only):

| appCode | callable code |
| --- | --- |
| `INVALID_INPUT` | `invalid-argument` |
| `NOT_AUTHORIZED`, `TRIAL_NOTICE_REQUIRED` | `permission-denied` |
| `SESSION_EXPIRED` | `unauthenticated` |
| `RATE_LIMITED` | `resource-exhausted` |
| `VERSION_CONFLICT`, `BUSY_RETRY` | `aborted` |
| `ALREADY_EXTENDED`, `ALREADY_CHECKED_IN`, `CODE_INVALID`, `CHECKIN_NOT_OPEN`, `CHECKIN_CLOSED`, `WINDOW_CLOSED`, `NOT_ASSIGNED`, `EXTENSION_NOT_POSSIBLE`, `UNDO_EXPIRED`, `WALKIN_NOT_ELIGIBLE`, `CORRECTION_DECIDED`, `EVENT_LOCKED`, `EVENT_STARTED`, `EVENT_CHANGING`, `EVENT_NOT_LOCKED`, `MFA_REQUIRED` | `failed-precondition` |
| `SUBSTITUTION_EXISTS` | `already-exists` |
| `RECORD_INVALID`, `KEY_INVALID` | `internal` (the sentence is always "Something went wrong. Try again.") |

- **Session first.** Every host callable resolves the session before it looks at the input. In order: (1) a bad, expired or revoked token, or a removed person → `SESSION_EXPIRED`; (2) a person in a `kind: 'trial'` org who has not agreed to the notice → `TRIAL_NOTICE_REQUIRED`; (3) a records-only session → `NOT_AUTHORIZED` (see "records-only" per callable); (4) then the input.
- **Times** are UTC ISO strings with milliseconds (`2027-03-10T18:00:00.000Z`). Durations are whole minutes. Screens show the organization's zone.
- **Paths** are full resource paths. A host callable never takes a bare ID for an event or offering.
- **Unknown fields.** Where §2 says "exactly these fields", extra or missing fields are refused. Calendar callables refuse extras and treat a missing required field as invalid.

## 1. The check-in window (`HostWindow`)

`attendance.window`, `attendance.hostView` and every `HostEvent.checkin` answer the same object (R-API-051, R-API-052):

| field | meaning |
| --- | --- |
| `opensAt` | exam start − 15 min. |
| `closesAt` | `min(start + 10 min, end)`; after the one extension `min(start + 20 min, end)`. |
| `extended` | true after `attendance.extend`. |
| `firstCodeShownAt` | the first time any ISA's code was shown for this exam. **Present only after a code has been shown**, and only for a host of the exam (an assignee's answer never has it). |
| `state` | `scheduled` before `opensAt`; `open` from `opensAt` (inclusive) until `closesAt` (exclusive); `closed` from `closesAt` on, as soon as the window ends, without waiting for the close-out job; `not_run` once the close-out job found that check-in did not run. The stored `closed` and `not_run` always win. |
| `confirmBy` | exam end + 24 **real** hours (not "the next day"). The deadline to confirm or mark. |
| `serverNow` | `attendance.window` and `attendance.extend` only: the server's clock. |

## 2. Existing callables (as on main)

Every one first does the "session first" steps of §0. "Records-only" says what a records-only session gets; for these it is always `NOT_AUTHORIZED`.

### attendance.code (`attendance-code`)
- **In:** exactly `{eventPath, personId}`. **Out:** `{code, qr, validUntil}`. The code is the 6 digits the ISA types. Never log it.
- **Checks, in order:** input shape → `INVALID_INPUT`; event path and person ID format → `INVALID_INPUT`; the secret key (`KEY_INVALID`); the event exists (`INVALID_INPUT` "This event does not exist.") and is valid (`RECORD_INVALID`); the caller is a host of that event in their own org (`NOT_AUTHORIZED`); the person is not the caller (`NOT_AUTHORIZED`); the exam is locked (else `CODE_INVALID`); the window is open (`CHECKIN_NOT_OPEN` before, `CHECKIN_CLOSED` after); the person holds a slot (`NOT_ASSIGNED`); the person has not checked in (`ALREADY_CHECKED_IN`, with `details.at`, §4); the slot is `assigned` (else `NOT_ASSIGNED`).
- **Writes:** `firstCodeShownAt` on the first view; one audit entry per view (never the code).

### attendance.confirm (`attendance-confirm`) — Mark present
- **In:** exactly `{eventPath, personIds, reasonCode}`. `personIds`: 1 to 40 IDs (repeats dropped). `reasonCode`: `device_problem` | `code_not_working` | `no_device` | `other`.
- **Out:** a **bare array**, one entry per person: `{checkinPath, status: 'present', method: 'host', at, existing}`. `existing` is true when that person was already present and nothing changed.
- **Checks:** input; event exists; caller is a host of the event; the caller is not in the list (`NOT_AUTHORIZED`); the window to mark is open, from `opensAt` until `confirmBy` (`WINDOW_CLOSED`); then each person: holds a slot (`NOT_ASSIGNED`, and the whole call fails), has no decided correction (`CORRECTION_DECIDED`), has no walk-in waiting (`SUBSTITUTION_EXISTS`). One transaction for all people.
- **Undo:** the host who marked may undo for 10 s (`attendance.unconfirm`).

### attendance.unconfirm (`attendance-unconfirm`)
- **In:** exactly `{checkinPath}`. **Out:** `{checkinPath, undone}`. `undone: false` means there was nothing to undo (a repeat call, no record, or the record was not a Mark present).
- **Checks:** path format (`INVALID_INPUT`); the path is in the caller's org and the caller holds the host role in that unit (`NOT_AUTHORIZED`); a Mark present by another host (`NOT_AUTHORIZED` "Only the host who marked this can undo it."); more than 10 s + 2 s grace after the mark (`UNDO_EXPIRED`).

### attendance.extend (`attendance-extend`)
- **In:** exactly `{eventPath}`. **Out:** `{opensAt, closesAt, extended: true, state, serverNow}`.
- **Checks:** event exists; caller is a host of the event; already extended → `ALREADY_EXTENDED` (with `details`: `opensAt`, `closesAt`, `extended`, `serverNow`); the window is open (`CHECKIN_NOT_OPEN`, `CHECKIN_CLOSED`); the close is already at the exam end (`EXTENSION_NOT_POSSIBLE`).

### attendance.window (`attendance-window`)
- **In:** exactly `{eventPath}`. **Out:** `HostWindow` plus `serverNow` (§1). Allowed for a host of the exam, or an ISA assigned to it.
- **Checks:** path format; the caller's org matches and the caller holds the host or worker role in the unit (`NOT_AUTHORIZED`, before anything is read); the event exists (`INVALID_INPUT`); the caller is a host of the event or holds a slot in it (`NOT_AUTHORIZED`).
- Existing quirk, not changed: a path in the caller's unit that names no event answers `INVALID_INPUT`, so a host can tell "missing" from "not yours" on this callable. `attendance.hostView` does not (§3).

### attendance.confirmNotRun (`attendance-confirmNotRun`)
- **In:** exactly `{eventPath, personIds, outcome, reasonCode}`, one outcome per call. `outcome`: `present` | `not_here` | `not_present`. **Out:** `null`.
- **A host of the event:** `present` is the same as `attendance.confirm` (reason from the Mark present list; the same checks and codes). `not_here` records the answer and changes nothing (the item goes to the coordinator): the caller is a host (`NOT_AUTHORIZED`), not in the list, before `confirmBy` (`WINDOW_CLOSED`), each person holds a slot (`NOT_ASSIGNED`). `not_present` from a host goes the unit-admin way and is refused `NOT_AUTHORIZED` unless the caller is also a unit admin.
- A unit admin who is not the person: `present` or `not_present`, reasons `host_statement` | `record_error` | `no_evidence`; `not_here` → `NOT_AUTHORIZED`.

### attendance.walkInCandidates (`attendance-walkInCandidates`) — the web's `attendance.walkInSearch`
- **In:** exactly `{eventPath, query}`; `query` 2 to 40 characters. **Out:** a **bare array** of at most 5 `{personId, displayName}`; never the exam's own assignees.
- **Checks:** input; event exists; caller is a host of the event; check-in has opened (`CHECKIN_NOT_OPEN`); the exam has not ended (`WINDOW_CLOSED`); at most 10 searches per host per exam (`RATE_LIMITED`, no wait time). Each search is audited with the query length, never the text.

### attendance.requestSubstitute (`attendance-requestSubstitute`) — the web's `attendance.walkIn`
- **In:** exactly `{eventPath, absentPersonId, walkInPersonId, attested: true}`. **Out:** `{substitutionPath}`.
- **Checks:** a wrong key set → `RECORD_INVALID` (generic sentence); `attested` not `true` or a bad ID/path → `INVALID_INPUT`; event exists; caller is a host; check-in open, the exam running and locked (`WINDOW_CLOSED`); the absent person holds a slot (`NOT_ASSIGNED`) in a state that can be replaced; one walk-in per shift and per person (`SUBSTITUTION_EXISTS`); eligibility (`WALKIN_NOT_ELIGIBLE`, no reason, ever).

### events.create (`events-create`)
- **In:** `{offeringPath, kind, startsAt?, endsAt?, locationIds?, inPerson, extraSlots}`. Extra fields refused; `startsAt` and `endsAt` come together or not at all (then the offering's next class meeting is used); `kind` is lowercase letters, digits and `_`, 1 to 32 characters, starting with a letter; `locationIds` 1 to 10 distinct IDs (default: the offering's room); `inPerson` a boolean; `extraSlots` a whole number 0 to 20; an exam lasts more than 0 and at most 1440 minutes.
- **Out:** `{path, event}` where `event` is the stored event document (`offeringId, unitId, hostIds, kind, startsAt, endsAt, locationIds, inPerson, headcount, requestedExtraSlots, requiredSlots, creditMinutes, shortNotice, status, lockAt, lockedAt, alertsSent, changingSince, cancelling, cancelReason, version, createdAt, updatedAt, updatedBy`).
- **Checks:** input (`INVALID_INPUT`); the caller holds the host role in the offering's unit (`NOT_AUTHORIZED`); the offering exists; the caller is one of its hosts (`NOT_AUTHORIZED`); the rooms exist and the Rules engine accepts the dates (`INVALID_INPUT`).
- **Records-only:** has no unit roles, so `NOT_AUTHORIZED`.

### events.update (`events-update`)
- **In:** exactly `{eventPath, patch, version}`; `patch` holds only `kind, startsAt, endsAt, locationIds, inPerson, extraSlots` (after the lock only `startsAt, endsAt, locationIds`, and only inside the 15-minute correction of a short-notice exam). **Out:** `{path, event}`.
- **Checks, in order:** caller is a host of the unit; the event and its offering exist; the caller is one of the offering's hosts (`NOT_AUTHORIZED`); check-in has opened (`EVENT_STARTED`); cancelled (`INVALID_INPUT`); locked (`EVENT_LOCKED`); `version` differs from the stored one (`VERSION_CONFLICT`); then the patch (`INVALID_INPUT`). A unit admin of a locked exam takes the admin path (also `EVENT_CHANGING`, `EVENT_NOT_LOCKED`).
- Existing quirk, not changed: an extra top-level field is refused with a plain error, so the screen sees `internal` and no `appCode`.

### events.cancel (`events-cancel`)
- **In:** exactly `{eventPath, reason, version}`; `reason` is one of `schedule_change`, `course_cancelled`, `room_unavailable`, `host_unavailable`, `posted_in_error`, `other`. **Out:** `{path, event}`.
- **Checks:** `reason` first (`INVALID_INPUT`), then the same gates as `events.update`.

### slots.hostSlots (`slots-hostSlots`) — in the code, `eventHostSlots`
- **In:** exactly `{eventPath}`. **Out:** a **bare array** of `{slotPath, state}` with `state` one of `open` | `assigned` | `checked_in`. A held slot reads `open`; slots nobody can take are left out. Counts only; no names.
- **Checks:** the caller holds the host role in the unit (`NOT_AUTHORIZED`); the event and offering exist (`RECORD_INVALID`); the caller is one of the offering's hosts (`NOT_AUTHORIZED` "You are not a host of this event.").
- Existing quirk, not changed: a request that is not exactly `{eventPath}` answers `internal` with no `appCode`.

## 3. New reads (T2-019 §2)

All four: session first; refuse a records-only session (`NOT_AUTHORIZED`); count against the read-rate limit of 60 a minute per person (`RATE_LIMITED` with `details.retryAfterMs`, R-API-011); work in a trial org only after the notice is agreed (`TRIAL_NOTICE_REQUIRED`); then validate the input; the input is exactly the fields listed.

### events.listHosted (`events-listHosted`) — R-API-054
- **In:** `{from, to, cursor?}`. `from` and `to` are UTC times; `from` ≤ `to`; the range is at most 120 days; `cursor` is the opaque `next` of the previous page. Anything else → `INVALID_INPUT`.
- **Out:** `{events: HostEvent[], next?}`. At most 50 per page, ordered by start then path. `next` is present only when more follow; pass it as `cursor`. Paging continues with no repeats and no gaps. An empty range answers `{events: []}`.
- **What it lists:** exams starting in `[from, to]` of the caller's own offerings (the caller is in the event's hosts), in every unit where the caller holds the host role, in the caller's org only. Cancelled exams are included (`state: 'cancelled'`).
- **`HostEvent`:** `eventPath, offeringPath, title, courseCode, kind, startsAt, endsAt, unit: {id, name}, locations: [{id, building, room, mapUrl}], inPerson, extraIsas, state, canEdit, version, checkin: HostWindow, filled, needed`.
  - `title` is the stored `kind` (there is no separate title); `courseCode` is `"{subject} {catalog}"`; `extraIsas` is the requested extra slots.
  - `state`: `cancelled` (also while a cancellation is being applied); `done` (completed, or the exam end has passed); `posted` (not locked yet); `checkin_open` (locked and the window is open); otherwise `locked`.
  - `canEdit`: true only while the host could still change it (before the lock, or the 15-minute correction of a short-notice exam), the exam is not cancelled and check-in has not opened.
  - `filled` is slots assigned or checked in; `needed` is the required slot count. Counts only, no ISA names (T-56).
  - `mapUrl` is `""` until map links exist.

### offerings.listHosted (`offerings-listHosted`) — R-API-055
- **In:** `{}`. **Out:** `{offerings: HostOffering[], units: Unit[]}`.
- `HostOffering`: `offeringPath, courseCode, title, unit: {id, name}, meeting: {weekday, startMinute, endMinute, room} | null`. `weekday` 1 = Monday; minutes from midnight in the organization's zone; `title` is the course code (offerings store no separate title); `meeting` is the first weekly meeting, `null` when the course has no fixed time; `room` is `"{building} {room}"` or `""`.
- At most 200 offerings, soonest term first is not promised; ordered by course code. Only offerings where the caller is a host, in units where the caller holds the host role.

### locations.list (`locations-list`) — R-API-056
- **In:** `{unitPath}`. **Out:** `{locations: [{id, building, room, mapUrl}]}`, at most 500, ordered by building then room.
- **Who:** a host or a unit admin of that unit, in their own org; otherwise `NOT_AUTHORIZED`. Rooms belong to the organization (there are no unit-level rooms), so this lists the organization's rooms.

### attendance.hostView (`attendance-hostView`) — R-API-057, R-API-058, R-API-059
- **In:** exactly `{eventPath}`. **Out:** `{assignees, window, cancelled}`.
- **Who:** a host of that exam only, in the caller's own org, checked on the full path. Every other case answers the same: `NOT_AUTHORIZED`, message "This exam isn't one of yours." That covers another professor's exam (of the same offering group or not), an exam that does not exist, an exam in another unit where the caller is no host, and another org's path. A path that is not a path at all is `INVALID_INPUT`.
- **`assignees[]`:**
  - `personId`;
  - `displayName`: the stored name; with none, or one that contains `@`, `"ISA "` plus the last 4 characters of the internal person ID, and 6 characters when two rows in the answer would otherwise show the same text; never an email, or any part of one;
  - `status`: `assigned` | `checked_in` | `no_check_in` | `not_run` | `substitute_pending`;
  - `at`: when they checked in (only with `checked_in`);
  - `afterStart: true`: only for a check-in with the ISA's own code that came after the start while the host had shown the first code before the start (P-55, P-66); never for Mark present, a correction or a walk-in;
  - `checkinPath` and `confirmedAt`: only on a Mark present made by **the caller** that can still be undone (10 s + 2 s grace). A second host sees the first host's mark as `checked_in` and none of these two fields.
- **`window`:** `HostWindow` (§1). **`cancelled`:** true when the exam is cancelled or being cancelled; its `assignees` are then empty.
- **Never in the answer:** email, ID, hours, holds, score, contest or correction details, other exams, or the reason for a Mark present.
- **Audit (R-API-059):** each successful read writes one disclosure record (T-22): `subjectIds` are the assignees returned, the recipient is the caller, `recipientKind: 'school_official'`, `basis: 'legitimate_educational_interest'`, `purpose: 'exam_supervision'`, categories `['attendance']`. In a `kind: 'trial'` org the labels are `trial_participant` and `trial_consent`. **Each refusal also writes its own audit entry** (`attendance.hostViewRefused`, the caller as actor, the exam path only when it is in the caller's org), in a transaction of its own so the refusal cannot undo it. An exam with no assignees writes the refusal-free access entry `attendance.hostViewed` with a count of 0 and no disclosure record.

## 4. Changes to existing answers (T-91)

- `attendance.window` (and `attendance.extend`) answer `HostWindow` (§1): the new `confirmBy`, the new state `scheduled`, `firstCodeShownAt` for hosts, and `closed` as soon as `closesAt` passes (R-API-051, R-API-052).
- **Error details (R-API-053).** The attendance callables now pass an engine error's details on as `details.details`:
  - `ALREADY_CHECKED_IN` (`attendance.code`): `{at}`, the time the person checked in, when a record exists.
  - `RATE_LIMITED` (check-in attempts and the read limit): `{retryAfterMs}`, at least 1000.
  - `ALREADY_EXTENDED`: `{opensAt, closesAt, extended, serverNow}` (was dropped before).
  Nothing else carries details. No detail ever names a person.

## 5. Where `types-host.ts` (T3-002) differs from the server

| Web name or shape | Server |
| --- | --- |
| `events.listHosted` in `{unitPath?, from, to}`, out `{events}` | in `{from, to, cursor?}` (no `unitPath`); out `{events, next?}` |
| `HostEvent.unit`, `HostLocation`, `HostWindow` | same shape (§3, §1); `meeting` can be `null` |
| `attendance.walkInSearch` out `{results}` | `attendance.walkInCandidates`, a bare array |
| `attendance.walkIn` out `{walkInPath, state}` | `attendance.requestSubstitute`, out `{substitutionPath}` |
| `attendance.confirm` out `{records}` with `byCode` | a bare array; no `byCode` (a person already checked in by code answers `existing: true`) |
| `attendance.unconfirm` in `{checkinPath}`, out `{undone: true}` | out `{checkinPath, undone}`; `undone` may be `false` |
| `attendance.confirmNotRun` in `{answers[]}`, out `{recorded}` | in `{eventPath, personIds, outcome, reasonCode}`, one outcome per call; out `null` |
| `events.update` in `{eventPath, version, ...fields}` | in `{eventPath, patch, version}`; `extraSlots` (not `requestedExtraSlots`) |
| `events.cancel` in `{reasonCode}`, out `{cancelled}` | in `{reason}`; out `{path, event}` |
| `events.create` in `requestedExtraSlots`, out `{event: HostEvent}` | in `extraSlots`, optional `startsAt`/`endsAt`/`locationIds`; out `{path, event}` (the stored document) |
| `slots.hostSlots` out `{open, assigned, checked_in}` | a bare array of `{slotPath, state}`; the web counts them |
| `attendance.extend` out `{closesAt, extended}` | a `HostWindow` plus `serverNow` (a superset) |

## 6. The case table

`host-cases.json` has `fixture`, `steps` and `cases`. A runner builds the fixture, applies each case's `setup` steps in order, sets the clock, calls the callable as `as`, and compares.

- **Fixture.** Org `o1` (zone `America/Los_Angeles`), unit `u1`; offerings `off1` (host `h1`, CS 101, room GMCS 333) and `off2` (host `h2`, CS 201); exams `e1` (`off1`, midterm, locked, two slots, starts `2027-03-10T18:00:00.000Z` = `@start`, runs one hour) and `e2` (`off2`, same time, host `h2`); ISAs `w1`, `w2`; a unit admin `a1`; `x1` a host in another org `o2`. `h1` and `h2` hold the host role in `u1`.
- **Time tokens.** `@start`, `@end`, with an offset: `@start-15m`, `@start+10m`, `@end+24h`, `@start+2d`. In `input` and `expect`, `@e1`, `@e2`, `@off1`, `@unit` are the full paths.
- **`as`:** `h1`, `h2`, `w1`, `w2`, `a1`, `x1`, or `fresh` (a trial-org person who has not agreed to the notice). `session: "recordsOnly"` gives that person a records-only session with every role.
- **Expected.** `ok` is a subset match (every key listed must be equal; `"@absent"` means the key must not exist; arrays must have the same length). `error` is the `appCode`; `details` is a subset match of `details.details`.
- **`audit`:** a list of `{action, count}` the case must have written, by action name.
