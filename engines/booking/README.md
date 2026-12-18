# Engine: booking

## Purpose

Booking owns slots and claims. The per-person booking record is the single serialisation point for every claim, drop and hold: every transaction reads and writes it, so two racing claims by one person conflict and one retries. It uses Identity for roles, Rules for every decision (eligibility, caps, conflicts, drops, holds), Hours for the ledger, Audit for entries, events and consumer marks, and Calendar's ports. General words only (worker, host, event, slot).

## Public interface

Only `index.ts` is public. Every input is validated; a refusal throws `BookingError` with a code (`INVALID_INPUT`, `SLOT_TAKEN`, `NOT_ELIGIBLE` with `.reason` from Rules, `HOUR_CAP_HARD`, `HOUR_CAP_SOFT`, `NEEDS_HOUR_REASON` (carries `details`: the worker's own numbers), `NEEDS_WORKER_RECONFIRM`, `OVER_CAP_TOO_LATE`, `OVER_CAP_NOT_APPROVABLE`, `ALLOCATION_TOO_LOW`, `REQUEST_ALREADY_PENDING`, `REQUEST_ALREADY_MADE`, `REQUEST_EXPIRED`, `REQUEST_NOT_PENDING`, `REQUEST_NOT_FOUND`, `STALE_VERSION`, `SELF_DECISION`, `EVENT_NOT_LOCKED`, `EVENT_STARTED`, `EVENT_CHANGING`, `HOLD_NOT_ALLOWED`, `SLOT_STATE`, `BOOKING_RECORD_MISSING`, `RECORD_INVALID`, `BUSY_RETRY`). Transactions come from the caller as a `BookingRuntime` (`transact`, `isContention`, `sleep`, `random`); `transact` must run ONE attempt, because Booking retries itself.

| Function | What |
| --- | --- |
| `claimSlot(ctx, slotPath, runtime)` | One transaction: slot to `assigned` (version +1, `claimedAt`), private assignment, booking record, ledger (via Hours), audit entry and `slot.claimed`. Idempotent for the holder. Retries contention 5 times with jittered back-off, then `BUSY_RETRY`. |
| `claimSlot(..., {ownHoldOnly: true})` | What `slots.claim` calls: a single slot is claimed only for the caller's own live hold (`NOT_ELIGIBLE` / `NO_OWN_HOLD` otherwise); a slot already taken answers `SLOT_TAKEN` before any other read. Counts against the claim rate limit (10 attempts per 10 s per person, then `RATE_LIMITED`; counter at `people/{p}/claimRate/current`). |
| `claimAny(ctx, eventPath, runtime)` | `slots.claimAny`: the server lists open slots through `runtime.snapshot` (plain reads outside any transaction, no locks, used as hints only); a worker who already holds a slot in the event gets it back (R-CLM-038); it tries own hold first, then the rest shuffled, tries each once; a lost slot moves on, contention on every candidate ends in `BUSY_RETRY`, nothing left ends in `SLOT_TAKEN` (R-CLM-036). |
| `readEventAssignments`, `readUnitDrops`, `unwrapRead` | The only way a unit admin reads assignments and drops (rules deny direct reads, R-SEC-053); each read writes a disclosure entry, and a refused read writes `read.denied` and returns `{ok:false}` (the caller commits, then `unwrapRead` throws). Drops are read one page at a time for one term (`{termId, afterId?, limit<=200}`). |
| `releaseSlot(ctx, slotPath, runtime)` | The assignee drops: slot to `open`, assignment cleared, booking and ledger reduced, a `drops` record (late flag), `slot.released`. Dropping a slot you do not hold returns its state. |
| `holdSlot(ctx, slotPath, runtime)` | A 2-minute hold (`slot.held`), only where Rules `checkHold` allows. Written exactly like an over-20 hold: public slot `held: true` (no end time), `private/assignment` naming nobody, holder and end in `private/hold` (T-53). |
| `applyEventChange(eventPath, version, deps)` | Consumer of `event.changed` / `event.cancelling`: per slot, keeps, moves or releases assignees (`slot.moved`, `slot.unassigned`), then Calendar `completeChange` and `markProcessed`. `deps` is the runtime plus `domainEventId`. |
| `requestOverCap`, `confirmOverCap`, `withdrawOverCap`, `decideOverCap`, `getOverCapRequest`, `listOverCapRequests`, `sweepOverCapRequests` | Over-20 requests (T2-008, P-40, folder `overcap/`). A claim over the soft limit (flag `overCapRequestsEnabled`, off by default) returns `NEEDS_HOUR_REASON` with the worker's own numbers and holds nothing; the second call (`textVersion: 'worker-v2'`, exact `maxGradingMinutes`, fixed reason codes, no free text) creates the request, holds the slot until `min(now+24h, start-24h)` exactly as an ordinary hold does (public `held: true`; holder, end and request in server-only `private/hold`; `private/assignment` names nobody, T-53). A coordinator approves (`coordinator-v1`, re-runs every claim check but the soft limit, lowers the allocation through Hours) or declines (fixed reasons). `confirmOverCap` answers the worker's Keep or reconfirm; `withdrawOverCap` also releases a kept slot. `sweepOverCapRequests` expires requests at their time and sends the halfway reminder (5-minute job). Reads write a named disclosure record; no one reads a request from a browser. |
| `setOverCapSwitch(owner, orgId, {enabled, instructionRef?}, runtime)` | Platform owner only (caller resolves them through Identity). Turning on needs the reference of the university's written instruction, stores it with who and when, audited (R-HRS-055). Turning off ends every open request as `voided` (`switch_off`), reopens or releases slots and emits the events; approval also refuses while off. Per request failures are counted, never fatal. |
| `readHostSlots(ctx, eventPath, tx)` | `slots.hostSlots`: an event's host sees each slot as `open`, `assigned` or `checked_in` only; a held slot is `open` (T-56). Hosts have no direct read of slot documents. |
| `clearLapsedHold`, `sweepLapsedHolds(source, runtime)` | Every minute: clears `held` on the public slot of an ordinary hold that has run out and deletes its hold record; repeat-safe, one failing slot never stops the rest. Claims re-check `private/hold`, so they never depend on it (R-SRV-014). |
| `releaseAllForPerson(personPath, unitPath, runtime)` | Roster removal: releases future slots of the person in the unit. |
| `createSlotPort(clock)` / `createBookingPort(clock)` | Calendar's `SlotPort` (`createSlots`, `openSlots`, `copyEventToSlots`) and `BookingPort` (`replaceOwnBusy`, `heldSlotsOverlapping`). |
| `canTransition`, `requireTransition`, `TRANSITIONS` | The slot lifecycle table (7 states). |

`createBookingRecord(tx, personPath, termId, { busyIntervals, enrolledOfferingIds }, now)` (T-46, for Import) creates a person's record for a term, or replaces only those two fields and nothing else.

## Events emitted

`slot.claimed`, `slot.released`, `slot.held`, `slot.unassigned`, `slot.moved`, `slot.reopened`, and `overcap.requested`, `overcap.awaitingWorker`, `overcap.confirmed`, `overcap.reconfirmed`, `overcap.approved`, `overcap.declined`, `overcap.expired`, `overcap.withdrawn`, `overcap.voided`, `overcap.reminder`, `overcap.notApprovable`, `overcap.reconfirmNeeded` (category `hours`, IDs and minutes only). Category `bookings`; the allow-list is `allowBookingField` (IDs, states, minutes, reason codes; no busy data).

## Data owned

`orgs/{o}/units/{u}/events/{e}/slots/{s}`, `.../slots/{s}/private/assignment`, `orgs/{o}/people/{p}/booking/{termId}`, `orgs/{o}/units/{u}/drops/{id}`, `orgs/{o}/units/{u}/overcapRequests/{id}` (server-only; the booking record gains `pending`), `.../slots/{s}/private/hold` (server-only: who holds the slot, until when, and which request if any; written for every hold, 2-minute or 24 h, so hosts and workers cannot tell them apart, T-53), `.../events/{e}/requesters/{p}` (server-only: the worker already made a request for the event, R-HRS-063; category `hours`, kept and legal-held like requests)

## Invariants

- Public slot documents never name a worker: every write sets `updatedBy: 'system'` (R-SEC-052); the assignee is only in `private/assignment`, and the holder of a hold only in `private/hold`. The public slot has `held` (boolean) and no hold length or expiry; `private/assignment` of a held slot is the same for every kind of hold (T-53).
- A booking-record write rebuilds `pending` from `withoutStale` (kept `event_moved` references survive expiry until the request ends, T-53); a request the system voids frees the worker's one request for the event.
- From `startsAt - checkInWindow` Calendar refuses host and admin changes (R-EXM-037); if one still arrives, `applyEventChange` keeps `checked_in` slots and emits `booking.changeKeptCheckedIn`. Events stuck in `changing` over 2 minutes are retried by a 5-minute sweeper (R-EXM-038); the consumer trigger also has `retry: true`.
- An admin recheck turns claim caps off, so both hour limits always run (R-EXM-039).
- A move releases only for a time conflict or the hour limit, never for the weekly or daily cap (R-EXM-036). Host checks read the offering's current `hostIds`; hosts cannot claim or hold their own event.
- Term overlap validation belongs to Import, not Booking.

- No transaction reads its own writes (writes are buffered); every attempt re-reads everything.
- A slot is `assigned` only with an assignee; a person never holds two overlapping slots; ledger minutes equal the sum of the person's assignments.
- No counter on the event document is written by a claim (R-PERF-004).
- Missing or malformed stored records fail closed; no time zone or limit is defaulted.

## Rule status

Implemented: R-EXM-003, R-EXM-018, R-EXM-025, R-STF-007, R-STF-010, R-CLM-013, R-CLM-016, R-CLM-018, R-CLM-019, R-CLM-020, R-CLM-023, R-DRP-004, R-DRP-005, R-DRP-010, R-DRP-011, R-HRS-016, R-SRV-014, R-SEC-020, R-PERF-004, R-CLM-032, R-CLM-033, R-CLM-034, R-STF-017, R-DRP-013 and (round 2) R-SEC-052, R-SEC-053, R-CLM-035, R-CLM-036, R-CLM-037, R-EXM-036, R-EXM-037, R-EXM-038, and (round 3) R-EXM-039, R-CLM-038, and (T2-008) R-HRS-019, R-HRS-020, R-HRS-021, R-HRS-027, R-HRS-031, R-HRS-032, R-HRS-052 to R-HRS-060, R-HRS-062, R-HRS-063, R-PRV-031.

Stay `designed`, and why:
- R-CLM-021, R-CLM-022, R-HRS-034: the unit and integration tests exist, but the rule also lists a load test (one worker, many concurrent claims across events); not written yet.
- R-PERF-003: only a scaled-down race (60 workers, 10 slots) runs in `apps/functions/src/slots.emulator.load.test.ts` (300 workers is too slow for the emulator); the BUSY_RETRY rate is printed, not asserted, to be measured on a real project.
- R-CLM-015: "no queries in a claim" conflicts with T-32 (Hours `ledgerView` uses a collection-group memberships query); needs a decision.
- R-CLM-002, R-CLM-017, R-SRV-011: need a rules test or end-to-end screens (listing open slots).
- R-EXM-022, R-EXM-026: verified by a lint check that belongs to `tools/lint-rules`.
- R-EXM-005, R-EXM-015, R-EXM-019, R-ACC-011, R-CLM-001, R-CLM-008, R-CLM-014, R-DRP-003, R-DRP-007..009: need Notifications, Attendance or Feedback.
- R-HRS-023 (its `load` proof is the staging load test), R-HRS-061 (Booking only emits `overcap.requested`; the content-free required notice is Notifications'), R-HRS-028, R-HRS-029, R-HRS-035: need Notifications or screens.

## Known gaps

- Slots in `checked_in` cannot be dropped through the table (`SLOT_STATE`); an event change leaves them unchanged and logs it; Attendance will decide.
- Import must create each person's booking record (`BOOKING_RECORD_MISSING` otherwise).
- `replaceOwnBusy` writes into every term's record because the port has no term.
- `heldSlotsOverlapping` reuses Rules `checkEligibility` as an overlap probe (Rules exports no overlap helper).
- Emulator tests (`*.emulator.*.test.ts`, rules tests) run in CI only; the emulator could not be downloaded in the build sandbox.

- R-CLM-016 stays `designed`: its unit and 12-worker emulator proofs pass, but its `load` proof is the 300-worker race on the staging Firebase project (T-38).
- R-CLM-038 stays `designed` with R-CLM-016 until the 300-worker staging load test passes (T-39).
- One pending request per week is checked inside the term's booking record only.
- The `overcap.reminder` (halfway) must be content-free like the first notice; its rule is left to Notifications (T2-010) with R-HRS-061. The retention job must list `events/*/requesters/*` (`hours` category) as purge candidates, and legal holds apply (T-53).
- Rules: R-HRS-064 (switch off voids open requests, approval refused while off) is implemented here; R-HRS-063's text still says `voided` bars a new request, while system voids no longer do (T-53 (5)); the wording needs a decision.

## T2-016 changes (decision T-79)

- Slot lifecycle has an eighth state, `unconfirmed` (R-EXM-041; R-EXM-025 retired). `settleWorkerSlot` moves a worker's slot and keeps the Hours ledger in step (a move to `no_show` excludes the minutes, a move out of it includes them).
- Every slot carries `checkInClosesAt` (R-CHK-040); `setCheckInClose` updates them on an extension and `backfillCheckInCloses` fills older slots.
- `substitute.ts`: `checkWalkIn` (same eligibility as a claim, survey gate off, over the soft limit refused) and `reassignSlot` (moves the shift and its minutes in one transaction, R-CHK-038, R-HRS-073).
