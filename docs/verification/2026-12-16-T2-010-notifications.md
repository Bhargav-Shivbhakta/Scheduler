# Verification — T2-010 Notifications engine

- **Task spec:** `docs/tasks/T2-010-notifications-engine.md`, including the Legal appendix and the T2-009 L-6 carry
- **Branch / PR:** `phase2/t2-010-notifications`, PR #9
- **Builder:** Development team (Claude Sonnet). Round 5 was done by a fresh Sonnet builder because the original agent could not be resumed.
- **Verifier:** Claude Opus, in fresh sessions that did not write the code
- **Legal:** `docs/legal/reviews/T2-010-notifications.md`, covering the build review and the round 3 and round 4 re-checks. No High is open (L10-1 and L10-10 are closed).
- **Decisions:** T-43 (as built), T-51 (rounds 2–3b), T-58 (round 4), T-62 (round 5)

## Round 2 (4ce26d7) — CHANGES REQUIRED

- **H1: P-44 not met.** A room-only change sent no event, Booking never emitted `slot.reopened`, and the fan-out ran while the event was changing.
- **H2: one failing job stopped all delivery.**
- **H3: R-NOT-024 was marked implemented while the feed token still appeared in request logs.**
- **Mediums:** attendance event names did not match; copy was not word for word; cancelled events sent a "reopened" email; malformed required notices were dropped.
- **Legal:** L10-1 (High) was the room-only gap, plus L10-2 to L10-9.

## Round 3 / 3b (f44f310) — CHANGES REQUIRED

- **High:** new professors got a removal notice (Legal L10-10), because "worker role absent" was treated as "removed".
- **Mediums:**
  - removal date one day off
  - I9-2 term and shifts missing
  - fairness only within a page
  - borrowed P-44 tags
  - conflicts with T2-008
- **Also fixed in 3b:** Booking no longer depends on Notifications, `slot.reopened` is sent only for freed slots, and real attendance payloads are used.

## Round 4 (673d323) — CHANGES REQUIRED

- **High:** T2-009's `close-role` emits `membership.changed` without `previousRoles`. Roster removal would release no slots and send no notice.
- **Mediums:**
  - the last page was released early
  - an incomplete shift list after a retry
- **Lows:** term choice, legal-hold paging.
- **Legal:** no High. It also gave the wording for `contest_overdue` and `shift_released`.

## Round 5 (f04408f) — APPROVE

`pnpm check` passed with 100% lines and 0 Rule Inspector errors.

- The typed `membershipChangedEvent` requires `previousRoles` in the type, at runtime and in the catalog.
- Each fan-out gets one `releasedAt`.
- The removal plan is saved, and each slot is marked as freed.
- `slot.holdEnded` re-offers the slot only to eligible workers and never tells hosts.
- Org-admin flag changes moved to a separate `orgAdmin.changed` event, which nothing else listens to.

## Merge-time and follow-up items

- **T2-009** must switch `identity/close-role.ts` to `membershipChangedEvent`. It won't compile until it does.
- **T2-008** must:
  - rebase onto this branch and keep the P-44 room-only change in `change-keep.ts`
  - emit `slot.holdEnded` instead of `slot.reopened` for an over-20 end
  - remove `holdUntil`/`holdBy` from `notifications-world.fakes.ts`
- **Lows:**
  - a hand-built `membership.changed` without `previousRoles` still compiles and is silently ignored by Booking (should raise an ops alert)
  - `removalPlans` has no retention mapping
  - a parked job is released at once, without the 30 s delay
- **Go-live (HANDOFF §5):**
  - L10-14 monitoring alert for required notice kinds
  - L10-5: feed token kept out of request logs, email-provider DPA, tracking off
  - the feed rate limiter works per instance only
  - Legal L13-10: the recipient check at send time for the Reporting ready notice
