# Engine: calendar

## Purpose

Calendar: owns events, their lifecycle (created, updated, locked, cancelled) and people's busy blocks. It uses Rules for every calculation, Identity for every role check and Audit for every audit entry and domain event, all in the caller's transaction. General words only (organization, unit, event, slot, worker, host).

## Public interface

Only `index.ts` is public; nothing else in this folder may be imported from outside the engine. The engine imports only the `index.ts` of `identity`, `rules` and `audit`. Times are UTC ISO strings with milliseconds (`2027-03-10T18:00:00.000Z`), durations are whole minutes. Every input is validated and an invalid one throws `CalendarError` (`INVALID_INPUT`); role failures throw Identity's `IdentityError` (`NOT_AUTHORIZED`, `MFA_REQUIRED`). Each function takes `deps: CalendarDeps` = `{ tx, auditTx, slots, bookings, now, newId }`; nothing is defaulted.

| Function | Who | What |
| --- | --- | --- |
| `createEvent(ctx, input, deps)` | host of the offering | `input` = `{ offeringPath, kind, startsAt?, endsAt?, locationIds?, inPerson, extraSlots }`. Start and end come together or both default to the offering's next class meeting; the room defaults to the offering's room. Required slots, lock time, credit minutes and the short-notice flag come from Rules (unit policy and the organization's time zone are read in the transaction). Writes the event (`version` 1), makes the closed slots, and records `event.created`. If `lockAt <= now` the same transaction locks it, opens the slots and records `event.locked`; `alertsSent` is pre-marked for every threshold already passed. |
| `updateEvent(ctx, path, patch, version, deps)` / `cancelEvent(ctx, path, reason, version, deps)` | host | Before the lock only. Everything calculated is recomputed and the slot count follows. After the lock: `EVENT_LOCKED`, except a short-notice event within 15 minutes of its lock, which goes through the change path below. A stale `version` is `VERSION_CONFLICT`. |
| `adminUpdateEvent` / `adminCancelEvent` (same arguments) | unit admin | Locked events only (`EVENT_NOT_LOCKED` before the lock). One transaction updates the event and its slot copies, sets `changing`, bumps the version and records `event.changed` or `event.cancelling`. A change may move the start, end or rooms (same room count); staffing never changes after the lock. |
| `completeChange(path, version, deps)` (one `deps.tx`) | Booking, when it has rechecked every assignee | `changing` becomes `locked` (or `cancelled`); the `version` must be the one the change produced. |
| `findStuckChanges(events, now)` | pure | Events `changing` for more than 10 minutes. |
| `lockDue(path, deps)` / `listDueForLock(port, now, limit?)` | the lock job | Locks one due event exactly once (marker `lockedAt`, deterministic event ID `lk_{eventId}`) and opens its slots. |
| `addBusyBlock(ctx, { personPath, pattern }, deps)` / `removeBusyBlock(ctx, { personPath, id }, deps)` | the worker, on their own path | Pattern per T-17 (`once` in epoch milliseconds, or `weekly`). `addBusyBlock` returns `{ id, path, warning }`; `warning` lists held slots the block overlaps (the block is saved anyway). Only `source: 'self'` blocks can be removed. |
| `prefillFromOffering(offering, nowMs, timeZone)` | pure | The next class meeting as `{ startsAt, endsAt, locationIds }`. |

Patch keys: a host before the lock may change `kind`, `startsAt`, `endsAt`, `locationIds`, `inPerson`, `extraSlots`; a change after the lock may change `startsAt`, `endsAt`, `locationIds`. Cancellation reasons are a fixed set (`CANCEL_REASONS`), never free text (T-25).

## Ports (decision proposal for the CTO: becomes a T-entry)

Calendar never writes slot or booking-record documents. All methods run inside the caller's transaction. The Booking engine (T2-006) implements the first two ports; the platform adapter implements `CalendarTx` and `EventQueryPort`; `apps/functions` wires them in.

```ts
interface CalendarTx {            // FirestoreDocTx needs `delete` and `list` added (follow-up)
  get<T>(path): Promise<T | undefined>;  set(path, data): void;  delete(path): void;
  list<T>(collectionPath): Promise<{ id: string; data: T }[]>;
}
interface SlotPort {
  createSlots(tx, eventPath, n, view: SlotTemplate, state: 'closed' | 'open'): Promise<void>; // exactly n slots s1..sn
  openSlots(tx, eventPath, slotIds): Promise<void>;        // lock job only; slots are committed
  copyEventToSlots(tx, eventPath, slotIds, view: EventCopy): Promise<void>;
}
interface BookingPort {
  replaceOwnBusy(tx, personPath, patterns: BusyBlock[]): Promise<void>;       // all sources, T-17 shape
  heldSlotsOverlapping(tx, personPath, block: BusyBlock, timeZone): Promise<string[]>; // slot paths
}
interface EventQueryPort { dueForLock(nowIso, limit): Promise<{ path }[]> }  // status scheduled, lockAt <= now
```

- `SlotTemplate` = `{ unitId, eventId, offeringId, startsAt, endsAt, locationIds, creditMinutes }`; `EventCopy` = `{ startsAt, endsAt, hostIds, locationIds, creditMinutes, version }`.
- `createSlots(n, view, state)` means "after the call the event has exactly `n` slots (`s1..sn`), all in `state`" (`closed` or `open`), including existing closed slots s1..sK, which become `open` on a move into the lock window (grow or shrink before the lock; `n = 0` on cancel; `view.previousCount` tells the adapter how many existed). Short-notice posts and host edits that move an event into the lock window create the slots already `open`; `openSlots` is called only by `lockDue`.
- **No port method may read the event or the slots written in the same transaction** (the platform buffers writes, so the read would not see them). Everything a method needs is passed in: counts, slot IDs, the template. `FakeSlots` stores slot documents in the fake store, buffers writes, and fails when a slot is missing, so a violation fails a test (T-28).
- `heldSlotsOverlapping` takes the whole block (not a single interval) because a weekly pattern has no single interval; Booking applies buffers (T-18) and the time zone. Calendar refuses returned paths outside the caller's organization.

## Events emitted

`event.created`, `event.updated`, `event.locked`, `event.cancelled`, `event.changed`, `event.cancelling`, `busy.added`, `busy.removed`. Audit categories: `events`, `busyBlocks` (an organization's retention schedule needs a period for each, or those entries are kept).

## Data owned

`orgs/{o}/units/{u}/events/{e}`, `orgs/{o}/people/{p}/busyBlocks/{id}` (`{ source, pattern, createdAt, updatedAt, updatedBy }`). Reads (not writes): `orgs/{o}/units/{u}/offerings/{id}` (`hostIds`, `pattern` = weekly meetings `{ isoWeekday, startMinute, endMinute }`, `locationId`, `enrollment`), `orgs/{o}/units/{u}/policies/current`, `orgs/{o}/public/profile` (`timezone`, required).

## Invariants

- Every function takes full resource paths, checks that the path's organization and unit match `ctx`, then checks the role.
- Functions that change state write their audit entry and domain event through Audit `record`/`emit` in the same transaction; a failure rolls everything back.
- A check order that never leaks: authorization, then lock state (`EVENT_LOCKED`), then the version (`VERSION_CONFLICT`).
- Durations are whole minutes and times are UTC. Dependency direction: engines import other engines' `index.ts` only.
- Limits (fail closed, no ID): at most 10 rooms, 20 extra slots, 24 hours per event, 200 busy blocks per person.

## Rule status

Implemented here, with tagged unit and integration tests: R-EXM-001, R-EXM-004, R-EXM-007, R-EXM-009, R-EXM-011, R-EXM-012, R-EXM-014, R-EXM-020, R-ACC-015, R-STF-013, R-EXM-027 to R-EXM-035, R-CLM-031, R-PRV-029, R-PRV-030; R-EXM-016 (already `implemented` by Rules; the setting of `changing` is added here); R-SEC-021 (busyBlocks rules tests).

Left `designed`, with reasons:

- R-EXM-003 and R-CLM-023: they need the real Booking ports. Calendar's calls are proven against fakes; Booking's tests (T2-006) must prove the real `openSlots` (slots open when the event locks) and `heldSlotsOverlapping` (the warning).
- R-EXM-005: the "never opens slots twice" half is proven here, but "never sends digests twice" needs Notifications.
- R-EXM-008: `verify_by` needs an e2e test of the screen; `prefillFromOffering` is built and tested (tagged).
- R-EXM-017: detection (`findStuckChanges`) is built and tagged; the alert to the unit admin and on-call is queued by a later task (Notifications).
- R-STF-007: the tests show hosts never change the slot count; "never takes a worker slot" is Booking's claim check.
- R-STF-010: the number of slots asked for equals `requiredSlots`; "slots are separate documents" and the real creation are Booking's.
- R-SEC-018 (read table for every collection): the events read rule and tests are added, the rest of the table is not.

## Not built here (follow-ups)

- `FirestoreDocTx` needs `delete` and `list`, and an adapter for `EventQueryPort` (collection-group query on `events` by `status` and `lockAt`, with its index).
- The Booking engine's ports and consumer (recheck assignees, call `completeChange`, recompute assignment credit and ledger minutes).
- Callables and the 5-minute job are in `apps/functions/src/calendar-handlers.ts` and tested, but not registered in `index.ts` until the real ports exist.
- Alerts for a stuck change, digests and unfilled alerts (Notifications).

Source: `docs/architecture/system-design-pack.md` (Engine interfaces, Firestore data model, flows 2, 3 and 8, API contracts), `docs/tasks/T2-005-calendar-engine.md`.
