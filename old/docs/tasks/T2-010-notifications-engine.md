# T2-010 — Notifications engine (outbox, push, email, alerts, calendar feed)

Owner: CTO (spec) · Builder: Development team (Claude Sonnet) · Verifier: fresh Opus session · Legal: pre-review of this spec, then a full review · Status: specified 2026-12-16; built in parallel.

## Goal

This engine is the only part of the system that sends messages. Other engines `enqueue` outbox messages inside their own transactions. A sender job leases outbox messages and delivers them by push (FCM web push) or email. Every message ID is deterministic, so a retry never sends the same message twice. On top of the outbox, the engine also runs:
- the 72/48/24 h unfilled-slot alerts;
- slot-reopened alerts;
- the weekly hours email;
- messages driven by domain events (claimed, released, changed, cancelled, over-20 request, allocation changed, restore skipped, over soft limit, kept checked-in);
- a private calendar feed.

## Sources

- **Design pack:** data model (outbox, prefs), engine interfaces (Notifications row), scheduled jobs (alerts, sender, weekly summary), privacy and operations controls (R-PRV-014 logger, R-SEC-042 monitoring).
- **Decisions:** T-21..T-25 (audit, consumerMarks), T-27, T-30/T-31 (worker and coordinator notices), T-34..T-39, P-30.
- **Legal reviews:** T2-005 (notice of admin changes), T2-006 (allocation-change notice), T2-007, T2-008 pre-review (notices with no names or hours).
- **Rules:** areas **R-NOT** and **R-ALR**, plus every rule whose `design` names Notifications.
- **`docs/process/build-checklist.md`:** every item.

## Build (`engines/notifications`)

1. **`enqueue(tx, message)` and `cancelQueued(tx, match)`.**
   - IDs are `{eventId}_{kind}_{recipient}`.
   - Templates come from a fixed list.
   - Message data carries IDs and codes only, never names or hours. Text is rendered at send time from data the recipient is allowed to see.
2. **Sender job.**
   - Leases messages for 60 s and delivers them by push or email through ports. Provider adapters are in `platform/firebase`; the email provider is chosen by config, and its secrets live in Secret Manager.
   - Retries with back-off, at most 5 attempts, then marks the message failed and emits `message.failed`.
   - Never logs tokens or addresses.
3. **Alert jobs.**
   - For each locked event with unfilled slots, sends at 72/48/24 h to eligible workers. Uses `alertsSent` as the idempotency key; each threshold is sent once.
   - Short-notice thresholds were already pre-marked by Calendar.
   - Reopened-slot alerts go to eligible workers.
   - Eligibility uses Rules on server-side data only.
4. **Preferences: `updatePrefs`.**
   - Covers channels, quiet hours and digest options.
   - Required notices (admin changes, over-20 decisions, allocation changes) cannot be switched off.
5. **Calendar feed: `calendarFeed(token)`.**
   - The token is random, can be revoked, and is stored only as a hash.
   - The feed shows the worker's own assignments and nothing else.
6. **Domain-event consumer.** Uses consumerMarks, runs with retries on, and is idempotent.
7. **Security rules and tests.** Outbox is unreadable by clients. A person reads only their own prefs.

## Constraints

- CLAUDE.md.
- No personal data in logs.
- Coverage is 100%.
- Branch `phase2/t2-010-notifications`, worktree `/home/claude/wt-t2-010`.

## Done when

- `pnpm check` and CI are green.
- Rules are proven.
- The Opus verifier approves.
- The legal review is recorded.

## Required changes from the Legal pre-review (these override the sections above)

Every Notifications finding in `docs/legal/reviews/2026-12-16-T2-009-010-011-spec-prereview.md` is binding. The main ones:

1. **(High) Content classes per template.**
   - Push text, email subjects and previews about personal records carry no content, only "You have an update about your shifts" (T-51).
   - Notices to hosts or coordinators never name a worker and never show hours. A drop notice says "1 slot reopened".
2. **Recipient check at send time.** Confirm the recipient is still an active member when the message is sent.
3. **Quiet hours are set per organisation, and apply to everyone equally for alerts that people race to claim.** A person cannot turn them off for those alerts. Email is never held.
4. **Expanded required notices.** Use the expanded list of notices that can't be switched off. Survey messages stay off while P-30 is off.
5. **Calendar feed.**
   - Strip calendar tokens from request logs.
   - Include only the person's own assignments, with no names of others.
   - Stop the feed when the person is removed.
   - Serve it with `Cache-Control: no-store`.
   - The UI warns that anyone with the link can see it.
6. **Email provider conditions.** The provider must sign a DPA, process data in the US, and have tracking off. List it on the public sub-processor list.
7. **Outbox retention category.** No promotional content and accurate headers in any message. A privacy link in every email. No SMS.

## Carried from T2-009 Legal review (L-6, T-54)

This must be done before any org goes `active`. When a person is removed, they get the I9-2 removal notice, which is required and cannot be muted. The notice gives the real term and the dates of the released shifts. It is sent from `person.shiftsReleased`, decision T-58. When a person has no other active membership, `person.removed` also revokes their devices and their calendar-feed token. Rules: R-NOT-034 and R-ACC-016.
