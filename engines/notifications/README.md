# Notifications engine (T2-010)

Turns domain events into outbox messages and delivers them by push and email. It also sends the
unfilled-slot alerts and the weekly summary, and serves each person's calendar feed.

Spec: `docs/tasks/T2-010-notifications-engine.md`. Legal pre-review: `docs/legal/reviews/2026-12-16-T2-009-010-011-spec-prereview.md`.

## Public interface (`index.ts`)

- `consumeDomainEvent` turns one domain event into messages. Idempotent through the audit consumer mark.
- `enqueue`, `cancelQueued`, `messageId`: deterministic IDs, so a repeat never double-sends.
- `runSender`: leases due messages and sends them. `startFanOut` and `runFanOut` queue large audiences in pages of 200.
- `runUnfilledAlerts` (72, 48 and 24 h), `runWeeklySummary`.
- `updatePrefs`, `readPrefs`, `setOrgQuietHours`.
- `rotateFeedToken`, `calendarFeed`, `redactFeedPath`, `buildIcs`.
- `registerDevice`, `unregisterDevice`, `forgetDevice`, `removeAllDevices`, `runDeviceCleanup`: push devices, at most 5 per person in fixed places `d1..d5`, 60-day retention, token never logged or audited.

## Data

Owned: `orgs/{o}/outbox/{eventId}_{kind}_{recipientId}`, `notificationJobs`, `alertMarks`,
`calendarFeeds/{sha256}`, `notificationSettings/current`, `people/{p}/prefs/notifications`,
`people/{p}/feed/current`. All are written only by Cloud Functions; the rules deny client access
(self may read prefs).
Read: membership, person status, `people/{p}/devices` (tokens, at most 5).

Events consumed: `event.locked|changed|cancelling`, `slot.released|unassigned|moved`,
`ledger.allocationChanged|restoreSkipped|overSoftLimit`, `booking.changeKeptCheckedIn`,
`membership.changed`, `person.removed` (deletes the person's devices), `overcap.*`, `attendance.checkedIn` (only `method: host`), `attendance.noShow`, `contest.decided`, `contest.decideByReminder` (names and payloads invented, see below). Emitted: `message.sent`, `message.failed`.

## Ports

`RecipientPort`, `FactsPort`, `AudiencePort`, `AlertSource`, `DirectoryPort`, `OrgSource`,
`FeedPort`, `PushPort`, `EmailPort`, `RateLimitPort`, `OutboxIndex`, `JobIndex`, `Clock`, `Log`.
Provider secrets come from Secret Manager through `SecretPort`; tests use fakes.
All ports are wired in `apps/functions` (no `NOT_WIRED` path). Eligibility is `eligibleAmong` from Booking (Rules
`checkEligibility` on server-side data; a worker who would need an over-20 request is not alerted).

## Invariants

- Message content is class-based (Legal N10-1): staffing shows course, kind, day, time, room and
  slots still needed; personal messages use a fixed content-free title and subject; coordinator
  text names no worker.
- Recipient membership is re-checked at send time (N10-2). Only `removal_notice` and
  `shift_released` may reach a former member.
- Quiet hours: organization window for competitive alerts, personal hours for non-competitive
  push. Nothing is held when the event starts within 24 h. Email is never held.
- Lease 60 s, back-off 1, 2, 4, 8 min, failed after 5 attempts. A partial failure keeps the
  channels already delivered.
- Provider idempotency key is a SHA-256 of message ID and channel. No person ID leaves the platform.
- Feed token: 256 bits, only the hash is stored, constant-time compare, every failure is the same
  empty 404 with `no-store`, token hidden in logs. The feed stops when the person is not active.
- No token, address, device token or personal data is logged. Errors are fixed strings.

## Rule status

Implemented (tagged tests): R-NOT-001, 003, 009, 012, 013, 015, 016, 017, 020..024; R-ALR-001, 002, 004, 005, 006,
007, 008, 009, 011; R-CLM-001; R-HRS-014. R-NOT-013 includes a rules test that needs the emulator (CI only).

Left `designed` (not this task's): R-NOT-004..008, 010, 018, 019, R-ALR-003, R-HRS-013, R-DRP-008, 009
(dashboards, survey and reminder templates, the monitoring alert, mute rules), R-PERF-010 (load test, staging only).

## Invented interfaces

`overcap.requested|approved|declined|expired` events (pending T2-008); `attendance.*` and `contest.*` events and payloads (pending T2-011); `people/{p}/devices/d1..d5` docs `{token, registeredAt, expiresAt}`;
`notificationSettings/current`; `notificationJobs`, `alertMarks`, `calendarFeeds`;
`unitId = 'org'` for org-wide messages; env `APP_BASE_URL`, `MAIL_FROM`, `MAIL_REPLY_TO`,
`EMAIL_PROVIDER`; secret `EMAIL_API_KEY`; token format `{orgId}.{43 chars}`.

## Untagged behaviours (no rule ID exists)

Content classes, send-time recipient check, org quiet hours, required-notice list, feed hardening,
outbox retention, footer wording, `cancelQueued`, hashed provider keys, malformed-event
handling, the weekly-summary note.

## Conflicts

- Calendar owns `alertsSent`, so this engine only reads it and records each threshold it sends in its own create-only
  `alertMarks` (decision T-43). Older thresholds that already have a mark are left as they are.
- The design pack has one `channel` field; the outbox uses `channels[]` with `delivered`/`skipped` (T-43).
- Preferences live under `orgs/{o}/people/{p}` because Identity owns the person document (T-43).

## Provider conditions (N10-6)

Before production: a signed data processing agreement, US-only processing, open and click
tracking off (the adapter sets this), and a sub-processor list kept in `docs/legal/`.

## Not built

The Hosting rewrite for `/ics/**` and the failed-message monitoring alert go to the go-live task (T-43). The feed lists
the person's own worker assignments only (a host's own events are not in it yet).

## Round 3 (decision T-51)

- **Isolation (R-NOT-027):** `runSender`, `runFanOut`, `runUnfilledAlerts`, `runWeeklySummary` and the device sweep catch errors per message, job, event, organization and device. A job is parked after 3 failures (`parked`, ops alert in the log). Push tries every device before a message is retried.
- **Fair order (R-NOT-026):** a competitive fan-out page is shuffled with `crypto.randomInt` and given a random sub-second `sendAfter`, so low IDs do not win.
- **Waiting audiences (R-NOT-030):** an `AudiencePage` with `hold: true` leaves the job untouched (the apps adapter holds while the event is `changing`).
- **Quiet hours (R-NOT-022):** both push and email of competitive notices wait for the window end unless the event starts within 24 hours; other email is never held.
- **Attendance payloads (assumed, the Attendance branch is not on origin):** `attendance.checkedIn {path, personId, method}`, `attendance.noShow {path, personId, confirmUntil, contestUntil}`, `attendance.contested {path, eventPath, personId, decideBy}`, `attendance.corrected {path, eventPath, personId, outcome}`. Notifications schedules the decide-by reminder itself (one per contest) and cancels it on a correction.
- **`slot.holdEnded {path: slotPath, state, reason}` (T-62):** T2-008 emits it when an over-20 hold ends and the slot reopens; eligible workers are re-offered the slot (shuffled, one shared `releasedAt`), hosts are told nothing. `slot.reopened` stays the event-level `{path: eventPath, version}` of a completed change.
- **Fan-out release (R-NOT-038):** the job's `releasedAt` is the moment its last page was queued plus 30 s; the sender holds every message of the fan-out until then.
- **Retention (R-NOT-028):** `runOutboxCleanup` deletes finished messages 30 days after their last change; a removal notice keeps the person's address as `emailSnapshot` only on that message.
- **Dead letters (R-NOT-029):** a malformed required notice is written to `orgs/{o}/deadLetters/{eventId}` (type and reason code only) with an ops alert.
- **Cancellations (R-NOT-031):** `slot.unassigned` with `event_cancelled` tells the worker only.
- **Known limits:** the feed rate limiter is per instance; `slot.reopened` over-announces slots that were already open; R-NOT-024 stays `designed` until the go-live path rewrite.


## Round 4 (decision T-58)

- **Removal notice (R-NOT-034):** sent only from `person.shiftsReleased` (Booking emits it once per removal). `membership.changed` sends nothing; Booking decides a real loss from `previousRoles`. The pack supplies the exact sentence; the shifts are listed or "None".
- **Fairness gate (R-NOT-026):** competitive fan-out messages carry `gate` (the job ID). The sender re-queues them (+30 s, no attempt counted) until the job has `releasedAt`, set when the last page is queued or the job is parked.
- **Contest notices (R-NOT-023):** `contest_opened` (unit admins), reminders at 3 days and 1 day, `contest_escalated` (organization admins) and `contest_overdue` (worker) at decide-by; all withdrawn on a decision or a host confirmation. Nothing is decided automatically.
- **Legal holds (R-NOT-028):** the outbox sweep skips held messages (`HoldPort`); unreadable holds skip the organization.
- **Change and re-offer scope (R-NOT-035, R-NOT-036)** are tested here and in Booking and Calendar.
- **Go-live, not done:** shift day and time in the `shift_released` email to a former member; failed-message alert for required kinds; Legal to confirm the `contest_overdue` wording and the `legalHolds` path.
