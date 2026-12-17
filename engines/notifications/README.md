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

## Data

Owned: `orgs/{o}/outbox/{eventId}_{kind}_{recipientId}`, `notificationJobs`, `alertMarks`,
`calendarFeeds/{sha256}`, `notificationSettings/current`, `people/{p}/prefs/notifications`,
`people/{p}/feed/current`. All are written only by Cloud Functions; the rules deny client access
(self may read prefs).
Read: membership, person status, `people/{p}/devices` (tokens, at most 5).

Events consumed: `event.locked|changed|cancelling`, `slot.released|unassigned|moved`,
`ledger.allocationChanged|restoreSkipped|overSoftLimit`, `booking.changeKeptCheckedIn`,
`membership.changed`, `overcap.*` (invented, see below). Emitted: `message.sent`, `message.failed`.

## Ports

`RecipientPort`, `FactsPort`, `AudiencePort`, `AlertSource`, `DirectoryPort`, `OrgSource`,
`FeedPort`, `PushPort`, `EmailPort`, `RateLimitPort`, `OutboxIndex`, `JobIndex`, `Clock`, `Log`.
Provider secrets come from Secret Manager through `SecretPort`; tests use fakes.
`FactsPort`, `AudiencePort`, `AlertSource` and `FeedPort` are NOT WIRED in `apps/functions`. They
fail closed with `NOT_WIRED`.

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

Implemented (tagged tests): R-NOT-001, 009, 012, 013, 015, 016, 017; R-ALR-004, 006, 008, 009; R-HRS-014.
R-NOT-013 includes a rules test that needs the emulator (CI only).

Left `designed`:
- R-ALR-001, 002, 005, 007: the alert candidate source and the eligibility adapter (Rules via
  Booking) are not wired; the 24 h marker deviates from the spec (see conflicts).
- R-NOT-003, R-CLM-001: depend on the same eligibility adapter.
- R-NOT-004..008, 010, 018, 019, R-ALR-003, R-HRS-013, R-DRP-008, 009: dashboards, survey and
  reminder templates, the monitoring alert and the mute rules belong to other tasks or staging.
- R-PERF-010: load test, staging only.

## Invented interfaces

`overcap.requested|approved|declined|expired` events (pending T2-008); `people/{p}/devices` docs;
`notificationSettings/current`; `notificationJobs`, `alertMarks`, `calendarFeeds`;
`unitId = 'org'` for org-wide messages; env `APP_BASE_URL`, `MAIL_FROM`, `MAIL_REPLY_TO`,
`EMAIL_PROVIDER`; secret `EMAIL_API_KEY`; token format `{orgId}.{43 chars}`.

## Untagged behaviours (no rule ID exists)

Content classes, send-time recipient check, org quiet hours, required-notice list, feed hardening,
outbox and device retention, footer wording, `cancelQueued`, hashed provider keys, malformed-event
handling, the weekly-summary note.

## Conflicts

- The spec says to use Calendar's `alertsSent` as the key. Calendar owns it, so this engine writes
  its own create-only `alertMarks`. Calendar should expose `markAlertSent`.
- The design pack has one `channel` field; the outbox uses `channels[]` with `delivered`/`skipped`.
- Preferences live under `orgs/{o}/people/{p}` because Identity owns the person document.

## Provider conditions (N10-6)

Before production: a signed data processing agreement, US-only processing, open and click
tracking off (the adapter sets this), and a sub-processor list kept in `docs/legal/`.

## Not built

Device-token registration and 60-day retention (N10-7), the Hosting rewrite for `/ics/**`, the
failed-message monitoring policy.
