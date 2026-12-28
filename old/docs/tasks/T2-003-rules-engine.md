# T2-003 — Rules engine

Owner: CTO (spec) · Builder: Development team (Claude Sonnet) · Verifier: fresh session, **Claude Opus** (drives claim eligibility and hour limits) · Legal: Legal team review · Status: in progress (2026-12-15)

## Goal

Pure, deterministic functions that decide everything rule-based about events and slots, with no
I/O, so they are exhaustively testable and reused by the Calendar, Booking and Hours engines.

## Sources

- `docs/architecture/system-design-pack.md`: Engine interfaces (Rules row, Hours ledger row);
  Key data flows 2 (post an exam), 3 (lock and open), 4 (claim), 5 (drop), 6 (survey hold), 10
  (over-20 request); Firestore data model (unit and org policy fields, defaults).
- `docs/product/plan-and-spec.md`: staffing tiers, posting and lock, claiming caps, hours ledger.
- `docs/rules/rules.yaml`: all rules in areas **STF**, **EXM** (lock/short-notice timing),
  **CLM** (eligibility and caps), **HRS** (soft/hard limits, over-20 request decision) and
  **DRP** (timing) that these functions decide. Every rule in the Rules engine must be tested
  (CLAUDE.md). Tag tests with rule IDs; `// @rule` on implementing functions.

## Build (`engines/rules`, general words only)

1. `Policy` types for unit and org policy with defaults (tiers 1–30/31–70/71–110/111+, weekly
   claim cap 3, daily shift cap 1, lockDays 7, alertHours [72, 48, 24], bufferMinutes 15,
   roundToMinutes 30, lateDropHours 24, softWeeklyMinutes 1200, hardWorkWeeklyMinutes 1200) and a
   validator (typed errors) for policy updates.
2. `requiredSlots(headcount, roomCount, extraRequested, policy)` — max(tier, one per room) + extra;
   extra never negative.
3. `creditMinutesFor(startsAt, endsAt, policy)` — duration + 2×buffer, rounded up to a multiple of
   roundToMinutes; whole minutes.
4. `lockTimeFor(startsAt, now, policy)` → `{ lockAt, shortNotice }`; reject starts in the past.
5. `weekKeyFor(instant, timeZone)` — ISO week in the org's time zone (an event counts in the week it
   starts); handle DST transitions.
6. `checkEligibility(input)` where input carries the worker's booking record view (assignments with
   times, busy intervals as weekly patterns, enrolled offering IDs, pending survey count, active
   hold), the slot/event view, both policies, the week ledger, and `now`. Returns either
   `{ ok: true, needsOverCapRequest: boolean }` or a typed reason: SLOT_NOT_OPEN, EVENT_NOT_LOCKED,
   EVENT_STARTED, NOT_MEMBER, ENROLLED_IN_OFFERING, TIME_CONFLICT, WEEKLY_CAP, DAILY_CAP,
   HOUR_CAP_HARD (work alone over hardWorkWeeklyMinutes), SURVEY_PENDING (only when the survey
   feature flag is on), HOLD_BY_OTHER. Conflict checks expand weekly patterns for the event's date
   only.
7. `checkDrop(input)` → allowed / EVENT_STARTED / NOT_ASSIGNEE, plus `late: boolean`.
8. `checkHold(input)` → allowed / HOLD_NOT_ALLOWED with reason (no pending survey, not within 72 h,
   already holding, 3 per day).
9. `decideOverCap(input)` → the new grading allocation for the week so allocated + work ≤ soft
   limit, or a refusal if impossible.
10. Property-based tests (fast-check, pinned) for tiers, rounding, week keys and caps, plus table
    tests for every rule ID.

## Constraints

CLAUDE.md rules; no Firebase imports at all in this engine; no proctoring words (use "worker",
"host", "event", "slot", "work minutes"). Branch `phase2/t2-003-rules`, worktree
`/home/claude/wt-t2-003`. Open a draft PR via the REST API when CI should run.

## Definition of done

`pnpm check` passes with 100% branch coverage on `engines/rules`; every rule decided here has a
tagged passing test and status `implemented`; Opus verifier approves; legal review recorded.
