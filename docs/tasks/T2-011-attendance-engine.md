# T2-011 — Attendance engine (personal check-in codes, host confirm, no-shows)

- **Owner:** CTO (spec)
- **Builder:** Development team (Claude Sonnet)
- **Verifier:** fresh Opus session. Check-in codes are named security-critical in CLAUDE.md.
- **Legal:** pre-review of this spec, then a full review
- **Status:** specified 2026-12-16; built in parallel

## Goal

Each ISA has a personal check-in code, which the host hands out in person (P-21, flow 7). The code is useless to anyone else, and an ISA who isn't there never receives one. The host can mark an ISA present if their phone fails. Assignments with no check-in by the end of the event become `no_show`. Check-in moves the slot to `checked_in`, which is a Booking state, changed through a Booking port.

## Sources

- Design pack:
  - flow 7
  - data model: `checkins`, and the HMAC key in Secret Manager
  - engine interfaces: Attendance row
  - threat model: code guessing, replay, sharing
  - security rules model
- Decisions: P-21, P-26 (no incident field), T-34..T-37 (checked_in slots; no changes once check-in opens)
- Rules: area **R-CHK**, plus every rule whose `design` names Attendance
- `docs/process/build-checklist.md`, every item

## Build (`engines/attendance`)

1. **`currentCode(ctx, eventPath, personId)`.** Only the event's hosts may call it, from 30 minutes before the start until the event ends, and only for an assignee of that event. The code is HMAC(secret key, eventId + personId + 60-second window), shown as 6 digits plus a QR payload. Every code view is audited.
2. **`checkIn(ctx, eventPath, code)`.**
   - It works only for the caller's own assignment, in the current window plus 10 seconds of grace.
   - Attempts are limited to 5 per minute per person, counted on the server.
   - Codes are compared in constant time and are never logged.
   - A successful check-in writes the check-in record, moves the slot to `checked_in` through the Booking port, audits it and emits `attendance.checkedIn`.
   - It is idempotent.
3. **`hostConfirm(ctx, eventPath, personIds)`.** Hosts use this to mark an ISA present, with `method: host`. It is audited, and a reason code is required.
4. **No-show job.** When an event ends, every assignment with no check-in becomes `no_show`. This is done once per assignment and emits `attendance.noShow`. A no-show is never automatic discipline, and it doesn't affect any score while P-30 is off.
5. **Key handling.** The HMAC key is read from Secret Manager through a platform port. Rotation is supported, with the old key accepted during the grace window. Tests use a fake key.
6. **Security rules and tests.** Check-ins are readable by the person and the event's hosts only. No client writes them.

## Constraints

- Follow CLAUDE.md.
- Never log codes, keys or attempts that contain a code.
- Coverage: 100%.
- Branch: `phase2/t2-011-attendance`. Worktree: `/home/claude/wt-t2-011`.

## Done when

- `pnpm check` and CI are green.
- Every rule is proven.
- The Opus verifier approves.
- The legal review is recorded.

## Required changes from the Legal pre-review (these override the sections above)

Every Attendance finding in `docs/legal/reviews/2026-12-16-T2-009-010-011-spec-prereview.md` is binding. The main ones are below.

1. **(High) A worked shift must not become an unfair no-show.**
   - Hosts can confirm attendance until 24 h after the event.
   - The worker gets a notice before anything becomes a no-show.
   - Contest-and-correct path: the worker has 21 days to contest. An admin who is not the worker decides. Hours update through events.
2. **No-show data never affects eligibility, removal or hiring.** Each of these gets a tested rule. Wording is neutral: "No check-in recorded".
3. **Reasons for marking present are fixed codes.** None may refer to an accommodation or to health.
4. **Admins read check-ins only through an audited function (T-41).** This applies to admins only. The person and the event's hosts still read their own records directly.
5. **What is never collected or stored:**
   - no location, IP address, device fingerprint or images
   - no person ID in the QR payload
6. **Retention and timing.**
   - Records use the retention category `attendance`.
   - Record `firstCodeShownAt`, so a host's delay never counts as lateness.
