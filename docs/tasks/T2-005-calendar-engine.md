# T2-005: Calendar engine (events, lock and open, changes, busy blocks)

Owner: CTO (spec) · Builder: Development team (Claude Sonnet) · Verifier: fresh session, **Claude Opus**. It is security-critical because it decides when claiming opens and who may change a locked event. · Legal: Legal team review · Status: specified (2026-12-15)

## Goal

Hosts post, move and cancel events. Events lock and open on time, exactly once. Admin changes to locked events put the event into `changing` safely. Workers add and remove their own busy blocks. The engine uses Rules for every calculation, and it writes its audit entries and domain events through the Audit engine (`record`/`emit`) in the same transaction.

## Sources

- `docs/architecture/system-design-pack.md`:
  - Engine interfaces (Calendar row)
  - Firestore data model (events, offerings, locations, busyBlocks)
  - Key data flows 2 (post), 3 (lock and open) and 8 (admin change, step 1 only)
  - API contracts (`events.create`, `events.update`, `events.cancel`, `busy.add`, `busy.remove`) and the error table
  - Scheduled jobs (lock and open)
  - Security rules model
- Decisions:
  - T-15: composition root
  - T-17: reason codes, busy-pattern schema
  - T-18: buffers
  - T-21 to T-25: audit
- Rules in `docs/rules/rules.yaml`. The ones this engine decides:
  - R-EXM-001, R-EXM-003, R-EXM-004, R-EXM-005, R-EXM-007, R-EXM-008, R-EXM-009, R-EXM-011, R-EXM-012, R-EXM-014, R-EXM-020
  - R-ACC-015
  - R-EXM-016 (setting `changing`)
  - R-EXM-017 (detecting a stuck `changing` event; the alert is queued by a later task)
  - R-STF-007, R-STF-010, R-STF-013
  - R-CLM-023 (busy block warning)
  - R-SEC-021 (busyBlocks part)
- Rules that need Booking, Notifications or Import stay `designed`, with the reason recorded in the README.

## Build (`engines/calendar`, general words only)

1. **Ports.** Calendar never writes slot or booking-record documents itself. It defines a `SlotPort` with these methods:
   - `createClosedSlots(tx, eventPath, n, slotView)`
   - `openSlots(tx, eventPath)`
   - `copyEventToSlots(tx, eventPath, view)`

   It also defines a `BookingPort` with `replaceOwnBusy(tx, personPath, patterns)` and `heldSlotsOverlapping(tx, personPath, interval)`. The Booking engine (T2-006) implements both, and `apps/functions` wires them in. This task supplies fakes for tests. Record the port shapes in a decision proposal in the README; the CTO will make it a T-entry.
2. **`createEvent(ctx, input, deps)`.**
   - Only the host of the offering may call it (use Identity's `requireHostOf`, or an equivalent offering-host check through Identity's public index).
   - It pre-fills date, time, room and length from the offering's pattern, and every field stays editable.
   - It validates everything and fails closed.
   - It calls `requiredSlots`, `lockTimeFor` and `creditMinutesFor` from Rules, using the unit and org policies loaded in the transaction. The org time zone is required.
   - It writes the event with `version: 1`, then calls `createClosedSlots`, Audit `record` and `emit('event.created')`.
   - **Short-notice exams:** if `lockAt <= now`, the same transaction also sets `shortNotice`, `status: locked` and `lockedAt`, calls `openSlots` and emits `event.locked`. `alertsSent[]` is pre-marked with every threshold that has already passed (R-EXM-011).
   - The host may correct a short-notice event for 15 minutes after posting (R-EXM-012). That correction goes through the change path in item 4.
   - Any number of events may be posted per offering (R-EXM-007).
3. **`updateEvent` and `cancelEvent` before the lock.**
   - Only the host may call them, with an optimistic `version`; a mismatch returns VERSION_CONFLICT.
   - After the lock, a host call is refused with EVENT_LOCKED (R-EXM-014).
   - An update recomputes `requiredSlots`, `lockAt`, `creditMinutes` and `shortNotice`.
   - The slot count may grow or shrink before the lock, through the ports.
   - Every change is audited and emits a domain event.
4. **Admin changes to locked events (flow 8, step 1).**
   - Only the unit admin may call this (R-ACC-015).
   - One transaction updates the event and its slot copies (through the port), sets `status: changing`, bumps the version and emits `event.changed` (or `event.cancelling`).
   - The consumer that rechecks assignees belongs to Booking (T2-006). Calendar provides `completeChange(tx, eventPath, version)`, which sets the status to `locked` or `cancelled`; Booking calls it when it finishes.
   - `findStuckChanges(events, now)` is a pure function that returns events that have been `changing` for more than 10 minutes.
5. **`lockDue(eventPath, deps)`.**
   - Within one transaction: if `lockedAt` is empty and `lockAt <= now`, it locks the event, opens its slots, emits `event.locked` and records the audit entry. Otherwise it does nothing (R-EXM-004, R-EXM-005).
   - `listDueForLock(query port)` returns the events the job should lock. The scheduled job wrapper belongs in `apps/functions`, and this task only needs a thin one.
6. **Busy blocks.**
   - `addBusyBlock` and `removeBusyBlock`. Only the worker who owns the block may call them, on their own path.
   - The pattern schema follows T-17 and is validated.
   - The busy block document, `BookingPort.replaceOwnBusy`, the audit entry and the event are all written in one transaction.
   - If the new block overlaps a slot the worker already holds, the block is still saved, and the result returns a warning listing the slot paths (R-CLM-023).
   - Only the `self` source can be removed by the worker.
7. **Firestore rules.**
   - `events` follow the design pack's security-rules table.
   - `busyBlocks` are readable only by their owner (R-SEC-021) and writable by no client.
   - Add rules tests.

## Constraints

- Follow the CLAUDE.md rules.
- Use only the public `index.ts` of identity, rules and audit.
- No proctoring words.
- Every input is validated, and the engine fails closed.
- Durations are in minutes, and times are UTC ISO strings, as in audit.
- `engines/calendar` has a 100% coverage threshold.
- Branch `phase2/t2-005-calendar`, worktree `/home/claude/wt-t2-005`. Open the draft PR through the REST API.

## Definition of done

- `pnpm check` and CI are green.
- Every rule this engine fully decides has a tagged test that proves it and the status `implemented`. No borrowed tags; any new behaviour without an ID is reported to the CTO.
- The Opus verifier approves.
- The legal review is recorded.
