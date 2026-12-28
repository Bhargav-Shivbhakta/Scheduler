# T2-007 — Booking engine (slots, claim, drop, hold, event changes)

Owner: CTO (spec) · Builder: Development team (Claude Sonnet) · Verifier: fresh session, **Claude Opus** (security-critical: claim transactions) · Legal: Legal team review · Status: specified (2026-12-15)

## Goal

This is the engine ISAs touch most. It does four things: claims a slot (first come, first served, inside one transaction), drops a slot, places a 2-minute survey hold, and keeps every booking and hours record correct when an admin changes or cancels a locked event. It implements Calendar's `SlotPort` and `BookingPort` and writes hours only through the Hours engine. Over-20 requests and their decisions are T2-008. This task builds the claim path up to the point where Rules reports `needsOverCapRequest`, and refuses there with `NEEDS_OVER_CAP_REQUEST` until T2-008 lands.

## Sources

- `docs/architecture/system-design-pack.md`: data model (slots, private assignment, booking record, drops); flows 4, 5, 6 and 8 (steps 2–4) and 9 (`releaseAllForPerson`); slot lifecycle (7 states); API contracts and error table; security rules model; threat model (claim races).
- Decisions: P-07, P-21, P-25, P-30, T-15, T-17..T-20 (Rules interface, buffers, holds, ceiling), T-21..T-25 (audit), T-26..T-28 (ports, started events, `createSlots` contract), T-29..T-33 (hours, restores, memberships).
- Follow-ups this task must close: `docs/verification/2026-12-15-T2-005-calendar.md` and `2026-12-15-T2-006-hours.md` (the Booking items), and Legal T2-005 M2/L3.
- Rules (`docs/rules/rules.yaml`), all areas CLM, DRP, EXM-003/005/015/018/019/022/025/026, STF-007/010, HRS-016/034, CLM-023, PERF-003, plus any rule whose `design` names Booking. Rules that need Notifications, Attendance or Feedback stay `designed`, with the reason in the README.

## Build (`engines/booking`, general words only)

1. **Documents** (design-pack shapes, general field names):
   - slot (public): `state` in the 7 lifecycle states, `version`, `creditMinutes`, times, `holdUntil`;
   - `private/assignment`: `assigneeId`, `holdBy`, `claimedAt`;
   - booking record `orgs/{o}/people/{p}/booking/{termId}`: `assignments[]`, `busyIntervals[]` (T-17 patterns), `enrolledOfferingIds[]`, `pendingSurveyCount`, `activeHold`, `holdsDayKey`/`holdsToday`, `version`;
   - `drops/{id}`.

   Only Booking writes slot state (R-EXM-022/025/026). The lifecycle transitions are a pure table with tests.
2. **Ports for Calendar** (T-26/T-28):
   - `createSlots`: afterwards the event has exactly n slots, all in `state`, including existing closed slots; never fewer than the slots already assigned.
   - `openSlots(slotIds)`: used by `lockDue` only.
   - `copyEventToSlots`.
   - `replaceOwnBusy`.
   - `heldSlotsOverlapping`: uses assignments only, never same-transaction busy data.

   No port method reads a document written earlier in the same transaction.
3. **`claimSlot(ctx, slotPath, deps)`** (flow 4), in one transaction:
   - Read the slot, assignment, event, both policies, the booking record, and the ledger view (from `hours.ledgerView`).
   - Call Rules `checkEligibility`, mapping every refusal through `API_CODE_FOR_REASON`.
   - The worker must be an active member of the unit. Refuse the event's own hosts (R-STF-007).
   - On success: set the slot to `assigned` (version + 1), write the assignment, update the booking record, call `hours.addWork`, then Audit `record` and `emit('slot.claimed')`.
   - On a contention retry, re-read everything. After 5 retries with jittered back-off, return BUSY_RETRY (R-CLM-018).
   - An expired hold counts as open.
   - Claiming a slot you already hold returns the current state, not an error.
4. **`releaseSlot(ctx, slotPath, deps)`** (flow 5):
   - Allowed only on a locked, not-started event (Rules `checkDrop`).
   - One transaction: slot back to `open`, assignment cleared, booking record reduced, `hours.removeWork` (which restores any over-20 approval, per T-31/T-33), a `drops` record with `late` set, then audit and `emit('slot.released')`.
   - Dropping a slot you no longer hold returns the current state.
   - Never let a worker drop someone else's slot.
5. **`holdSlot(ctx, slotPath, deps)`** (flow 6):
   - Use Rules `checkHold` with the eligibility result (survey gate ignored).
   - The hold lasts 2 minutes, one active hold per worker, at most 3 per day (day key).
   - When `surveysEnabled` is off, holds are never offered (P-30).
6. **`applyEventChange(eventPath, version, deps)`** (flow 8, steps 2–3; Legal T2-005 M2). This is a consumer of `event.changed` / `event.cancelling`, keyed on assignment and event version so a retry does nothing twice. For each assignee:
   - re-run conflict and hour checks against the new time;
   - release any assignment that conflicts or would break an hour limit (`hours.removeWork`) or move it (`hours.moveWork`);
   - recompute credit minutes;
   - record the notice given (minutes before start).

   An admin-caused release is never a drop and never late. When every assignee is done, call Calendar `completeChange`. On cancel, release every assignment. Use `consumerMarks` (T-24/T-25) for idempotency. Notifications are emitted as domain events only (the Notifications task sends them).
7. **`releaseAllForPerson(personPath, unitPath, deps)`** (flow 9): frees the person's future slots in that unit, one transaction per slot, and is idempotent.
8. **Platform**: add `delete` (buffered, guarded like `set`) and confirm `list` for `CalendarTx` and the booking adapter, with emulator tests.
9. **Firestore rules**:
   - slots are readable by unit members as in the design pack;
   - `private/assignment` is readable only by the assignee and the event's hosts;
   - booking records are owner-only;
   - drops are readable by unit admins only;
   - no client writes any of these.

   Add rules tests.
10. **Concurrency test**: an emulator integration test in which many workers race for the last slots. It must produce exactly n winners, no double assignment, and ledgers equal to the sum of assignments (R-HRS-016, R-PERF-003 within CI limits; mark the full 300-worker load test `designed` if CI can't run it).

## Constraints

- Follow CLAUDE.md. Import identity, rules, audit, calendar and hours only through their `index.ts`.
- No proctoring words.
- Fail closed on every input.
- Fakes must buffer writes and be at least as strict as `FirestoreDocTx` (lesson from T2-005).
- No free-text reasons anywhere.
- Audit entries and events carry slot paths, minutes and state only — never busy times (R-PRV-029).
- 100% coverage on `engines/booking`.
- Branch `phase2/t2-007-booking`, worktree `/home/claude/wt-t2-007`.

## Definition of done

- `pnpm check` and CI green, including the concurrency emulator test.
- Every fully decided rule has a proving tagged test (no borrowed tags), and untagged behaviours are reported.
- Opus verifier approves; legal review recorded.
- The Calendar handlers are registered in `apps/functions/index.ts` with the real ports.
