# T2-008 — Over-20 requests (worker request, coordinator decision)

Owner: CTO (spec) · Builder: Development team (Claude Sonnet) · Verifier: fresh session, **Claude Opus**. It is security-critical because it touches the 20-hour limit, FERPA hours records and claim transactions. · Legal: Legal team review · Status: specified (2026-12-16); amended after Legal pre-review (`docs/legal/reviews/2026-12-16-T2-008-spec-prereview.md`) and P-40

## Goal

Some claims would push a worker's grading allocation plus work over the soft limit. Today those claims are refused with `NEEDS_OVER_CAP_REQUEST`. This task replaces that refusal with the P-25 flow:

1. The worker asks the unit coordinator for approval and confirms they won't grade the extra hours that week.
2. The slot is held for the worker while the request is pending.
3. The coordinator approves or declines within 24 hours.
4. On approval, the slot is assigned, and the grading allocation for that unit and week is lowered in the same transaction.

An admin move that pushes an assignee over the soft limit also becomes a request instead of a release (T-35 (2), T-37).

## Sources

- Design pack: flow 10 (over-20 request, `overcap.decide`, `NEEDS_HOUR_REASON`), the data model (requests), API contracts and error table, and the scheduled jobs (request expiry).
- Decisions: P-07, P-25, P-30, T-17..T-20, T-29..T-33 (the Hours engine: `lowerAllocationForApproval`, `restoreApprovalAllocation`/`removeWork`, ALLOCATION_TOO_LOW), and T-34..T-39 (Booking).
- Legal reviews: T2-003 (Medium 2: approval assigns only together with the lowered allocation), T2-006 (neutral ALLOCATION_TOO_LOW wording, no silent expiry), T2-007 (labor-relations packet).
- Rules: R-HRS-002, R-HRS-017..R-HRS-030 (whichever cover the request), R-HRS-034, R-HRS-040, R-HRS-049, R-HRS-050, plus every rule whose `design` names over-cap requests. Rules that need Notifications stay `designed`.

## Build (`engines/booking` plus `engines/hours`, general words only)

1. **Request document** `orgs/{o}/units/{u}/overcapRequests/{id}`. It contains:
   - `personId`, `slotPath`, `weekKey`, `requestedMinutes`, `reasonCode` (fixed list), `workerConfirmed: true`
   - `state`: `pending | approved | declined | expired | withdrawn`
   - `expiresAt` (24 h), `decidedBy`, `decidedAt`, `version`

   Only that unit's coordinator (unit admin) and the worker may read it, and only through audited functions. No client can read or write it directly.
2. **`requestOverCap(ctx, eventPath, reasonCode, deps)`.** This runs when `claimAny` gets `needsOverCapRequest` from Rules. In one transaction it:
   - holds one open slot for the worker (`state: requested`, with `updatedBy: system` on the public slot);
   - writes the request;
   - audits it;
   - emits `overcap.requested`.

   The worker must confirm. A worker may have only one pending request per event. The hard limit is still refused outright (HOUR_CAP_HARD).
3. **`decideOverCap(ctx, requestPath, decision, version, deps)`.** Only the unit admin of the slot's unit may call it, and it uses an optimistic version check. Before deciding, it must:
   - refuse at or after `expiresAt` (REQUEST_EXPIRED);
   - re-run every check against current state, except the soft limit (Rules `mode: 'approval'`).

   On **approve**, in one transaction:
   - `hours.lowerAllocationForApproval`, which may refuse with ALLOCATION_TOO_LOW (the request then stays pending and the coordinator is told why in neutral words);
   - assign the slot;
   - `hours.addWork`;
   - audit and emit.

   On **decline**, the slot reopens.

   Approval never raises any allocation.
4. **Expiry job.** It runs every 5 minutes. A pending request past `expiresAt` becomes `expired`, its slot reopens, and both the worker and the coordinator get an event. A request never expires silently.
5. **Withdraw.** The worker may withdraw a pending request, and the slot reopens.
6. **Admin moves.** In `applyEventChange`, an assignee pushed over the soft limit (but not the hard limit) keeps the assignment, and the engine creates a pending request on the worker's behalf with reason `event_moved`. If it is declined or expires, the slot is released. That release is never a drop.
7. **Release and moves.** Releasing or moving an approved slot restores the allocation through `removeWork` or `moveWork` (T-31/T-33). Add tests for the request lifecycle combined with those paths.
8. **Remove `NEEDS_OVER_CAP_REQUEST`** from the API and the error table, and add the request API rows.
9. **Firestore rules and tests.** Requests are deny-all for clients.

## Constraints

- Follow CLAUDE.md.
- Fakes buffer writes and are at least as strict as `FirestoreDocTx`.
- No free text: reasons are fixed codes.
- Audit entries carry minutes, codes and paths only.
- Coverage: 100% on `engines/booking` and `engines/hours`.
- Branch: `phase2/t2-008-overcap`. Worktree: `/home/claude/wt-t2-008`.

## Definition of done

- `pnpm check` and CI are green.
- Every fully decided rule has a tagged test that proves it.
- Untagged behaviours are reported.
- The Opus verifier approves.
- A legal review is recorded.

## Required changes from the Legal pre-review and P-40 (these override the sections above)

1. **Admin-move requests (High):** a request created for an admin move starts as `awaiting_worker`, with `workerConfirmed: false`. The worker chooses one of two options:
   - **Keep:** the worker confirms, and the request goes to the coordinator.
   - **Release:** reason `hour_limit`, never counted as a drop.

   If the worker gives no answer by expiry, the slot is released. Only the worker's own call can set the confirmation.
2. **Self-decision (High):** the coordinator can never decide their own request (SELF_DECISION).
3. **Expiry (P-40):** `expiresAt = min(createdAt + 24 h, startsAt − 24 h)`. With under 60 minutes left before expiry, no request is created: the claim is refused with OVER_CAP_TOO_LATE, or on an admin move the slot is released with `hour_limit`. Fix any rule text that conflicts and record which rule IDs changed.
4. **University switch:** add `overCapRequestsEnabled` to org policy, off by default, turned on only by the university's written instruction. While it is off, claims over the soft limit are refused with HOUR_CAP_SOFT.
5. **Two-step worker consent:**
   - The first call returns NEEDS_HOUR_REASON with the worker's own numbers.
   - The worker then confirms with fixed first-person text (`worker-v2`) ending "If I end up working more, I will tell my coordinator so all my hours are recorded and paid." (R-HRS-056).
   - Store `confirmedMaxGradingMinutes`.
   - If the cut needed has grown by decision time, return NEEDS_WORKER_RECONFIRM.
6. **Coordinator confirmation:** the coordinator ticks the flow-10 confirmation, including other campus jobs. Every worker answers a yes/no `otherCampusJob` question, and the platform stores only that yes/no.
7. **Fair holds:**
   - A request past `expiresAt` reads as expired (and the slot as open to anyone who claims it); the sweep then ends it.
   - No hold is placed for a request that can never be approved (OVER_CAP_NOT_APPROVABLE).
   - A worker can have at most one pending request per week.
   - Pending requests count toward caps and toward time conflicts.
8. **FERPA:**
   - Nothing is written to `private/assignment` while a request is pending.
   - The public slot shows only a neutral `held` marker, so hosts cannot see the request.
   - Notices carry no names and no hours.
   - list, get and decide each write a named disclosure record.
   - The org admin and the platform owner have no access.
9. **Neutral copy:** ALLOCATION_TOO_LOW uses the exact wording given in the pre-review. It never names another unit or its minutes.
10. **Notice and lifecycle:**
    - The worker sees the expiry time.
    - The coordinator gets a reminder halfway to expiry.
    - `slot.reopened` alerts go out.
    - A move, a cancellation or a roster removal ends the request as `voided`.
    - Decline reasons are fixed codes.
11. **Labor-relations packet:** create `docs/legal/labor-relations-packet.md` with the 11 items listed in the pre-review, and append to it as features are added.

The CTO adds rule IDs for each of these items before the build starts. The builder must not invent IDs.
