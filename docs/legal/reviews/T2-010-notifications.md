# Legal and compliance review — T2-010 Notifications engine (build) — 2026-12-16

Reviewer: Legal and compliance team (Claude Opus, fresh session). **This is not legal advice.**
It spots issues and prepares questions for a human lawyer (decision T-14).

**Verdict: Not ready to merge.** One open High (L10-1). Fix it, re-run Legal on the change, and
the PR may merge with the Mediums tracked as go-live items.

## 1. Scope

PR #9, branch `phase2/t2-010-notifications` at `4ce26d7`, read in a fresh worktree. Read:
`CLAUDE.md` (privacy rules); `docs/tasks/T2-010-notifications-engine.md` and its Legal changes
appendix; `docs/legal/reviews/2026-12-16-T2-009-010-011-spec-prereview.md` (N10-1..N10-9);
decisions T-43 and P-44; `engines/notifications/*` (source, tests, README);
`apps/functions/src/notifications-*.ts`; `engines/booking/eligible.ts`, `change-slot.ts`,
`cancel-slot.ts`; `engines/calendar/change.ts`; `engines/identity/removal.ts`;
`platform/firebase/fcm-push.ts`, `email-http.ts`, `outbox-query.ts` and the notifications
blocks of `firestore.rules`; rules R-NOT-020..024 and R-ALR-011. Tests run:
`engines/notifications` and `apps/functions/src/notifications*` (26 files, 241 tests), all pass.
Emulator rules tests were read, not run. No Opus verification record for T2-010 was found in
`docs/verification/` at this commit; Legal normally reviews after the verifier.

Risk: **H** High (blocks the merge), **M** Medium (must be closed before any organization goes
`active`), **L** Low.

## 2. What is done well

- **Device tokens.** Stored only as `{token, registeredAt, expiresAt}` in fixed places `d1..d5`
  under the person; client access denied by rules (R-NOT-013 rules test). Expiry 60 days after
  the last registration; a daily sweep deletes expired records and the sender ignores an expired
  token before the sweep runs. Deleted on sign-out (`unregisterDevice`), when FCM reports the
  token dead, and on `person.removed`. Audit entries carry a device count only. No log line
  carries a token, address, person ID or message text; adapter errors are fixed strings.
- **Notice content (N10-1, FERPA).** Every template has a content class. Personal notices use the
  fixed push title and email subject "You have an update in Scheduler"; minutes appear only in the
  email body to the person's own university address. Host and coordinator notices are fixed
  sentences that name no worker and show no minutes ("1 slot reopened"). Staffing text shows
  course, kind, day, time, room and number needed only. Outbox data is IDs and codes only, checked
  against a per-template field list. No student data is read anywhere.
- **Recipients (P-44).** `event.changed` and `event.cancelling` go only to the event's `hostIds`;
  `slot.moved` and `slot.unassigned` go only to the affected worker; no unit admin or other worker
  receives a change notice. Re-offers go only to workers Rules (`eligibleAmong`, server data)
  says could claim now, excluding anyone who would need an over-20 request. Recipient role is
  re-checked at send time (N10-2).
- **Opt-out (N10-4, R-NOT-009/023).** Only templates marked mutable can be muted, and the check
  runs again at send time. Required notices always go by email regardless of the email switch;
  push is held only by personal quiet hours while the shift is more than 12 h away. No survey
  template exists while P-30 is off.
- **Email (N10-6, N10-8).** Plain text only (no tracking pixel), Postmark tracking off in the
  request, idempotency key is a hash, secret from Secret Manager, footer with privacy and settings
  links, no promotional content, no SMS.
- **Feed (N10-5).** 256-bit token, SHA-256 stored, constant-time compare, uniform empty 404,
  `Cache-Control: no-store`, own assignments only (course, kind, room, start, end), served only
  while the person holds a worker or host role; the app's own log line redacts the token.

## 3. Findings

| # | Area | Risk | Finding | Required change |
| --- | --- | --- | --- | --- |
| L10-1 | P-44 change notice to assigned ISAs (room change) | **H** | Booking's `keepAndMove` returns `kept` with **no event** when start, end and minutes are unchanged, so a **room-only change** produces no `slot.moved`. Notifications sends `event.changed` only to hosts. An assigned ISA is never told their exam moved rooms, which P-44 and N10-4 ("admin move of own shift") make a required notice. The likely result is a missed check-in recorded against the ISA (the T11-1 harm path). The `[R-NOT-023] a time or room change tells … the assigned workers` test emits `slot.moved` by hand, so the Rule Inspector counts a proof the real event flow does not give. | Every assignee kept through any time **or location** change gets the required `shift_changed` notice: either Booking emits `slot.moved` (or a new `slot.changed`) when `locationIds` differ, or Notifications enqueues `shift_changed` for each assignee once the change completes. Replace the hand-emitted test with one driven by Calendar `startChange` and Booking `recheckSlot` for a room-only change. |
| L10-2 | Removal and released-shift notices to a fully removed person | M | `createRecipientPort` returns `email: null` whenever the person's status is not `active`. Removing someone from their **last** unit sets status `removed`, so `removal_notice` and `shift_released` (the only `allowInactive` templates) are silently skipped in exactly the common case, a single-department ISA (I9-2, N10-2). The engine test passes only because its fake keeps the address. | For `allowInactive` templates, resolve the university address on record even when the person is `removed` (email only, no push). Add an adapter-level test with a `removed` person. |
| L10-3 | Re-offer and alert fairness (FCFS, R-CLM-013, B-25) | M | Fan-out pages walk memberships in person-ID order, and each message's `sendAfter` is the time its page was queued; the sender takes oldest first. For `slots_open`, `slot_reopened` and `unfilled_*`, the **same low-ID workers are always told first**, by seconds to minutes on large units. That is a standing, arbitrary head start in a race. | Give every message of one competitive fan-out the same release time (for example, set `sendAfter` once the job is done, or a common time fixed at job start), or shuffle the order per job. Tagged test that no recipient of a competitive fan-out is released before another. |
| L10-4 | Quiet hours and email (N10-3, R-NOT-022) | M | During organization quiet hours a competitive push waits, but the email goes at once. Most workers get email on their phones, so whoever reads email at 2 a.m. can claim before the push goes out to everyone. This follows our own pre-review wording ("email is never held"), which was wrong for competitive alerts. | CTO decision amending N10-3 and R-NOT-022: within org quiet hours, competitive alert **emails** are held with the push and released at the window end, unless the event starts within 24 h. Non-competitive and required email stay unheld. |
| L10-5 | Go-live carry-forwards (N10-5, N10-6) | M | Not in this PR, as T-43 allows: (a) Hosting/Cloud Run request logs for `/ics/**` still record the raw token until the go-live rewrite strips it; (b) no UI yet for the "anyone with this link…" warning; (c) email provider DPA (FERPA school-official terms), US processing, content-log retention, sub-processor list in `docs/legal/`; Resend tracking is a domain setting, not in the request, so confirm it is off. | Track all three in the go-live task; none may stay open when an organization goes `active`. |
| L10-6 | Outbox retention (N10-7, spec item 7) | L | No job deletes sent or suppressed outbox messages after 30 days, and outbox docs carry no retention category. | Add the 30-day deletion (legal holds respected) and the category before go-live. |
| L10-7 | Cancelled event | L | `slot.unassigned` with reason `event_cancelled` runs `reopen()`: the professor gets "1 slot reopened for your event" for a cancelled exam and an empty fan-out job starts. This is misleading, though no data leaks. | Skip the re-offer and host notice when the reason is `event_cancelled`. |
| L10-8 | Feed token after removal | L | The feed stops serving on removal, but the token hash is kept, so the old link works again if the person is re-added. The rate limit is per instance. | Delete the feed token on `person.removed`. Consider a shared rate limit at go-live. |
| L10-9 | Device "unused" | L | The 60 days count from the last registration, not the last use. This is fine only if the app registers again on each start. | Screens task: register again on each app start and sign-in; call `devices.unregister` on sign-out. |

## 4. Pre-review required changes — status

| Pre-review | Status |
| --- | --- |
| N10-1 content classes (H) | **Done**, tested per class. |
| N10-2 send-time recipient check | Done; the exception for former members is broken in the adapter (L10-2). |
| N10-3 org quiet hours | Done as written; L10-3 and L10-4 refine it. |
| N10-4 required notices | Done for the list, except room-only changes (L10-1). Surveys absent. |
| N10-5 calendar feed | Engine parts done; Hosting log stripping and the UI warning are deferred (L10-5). |
| N10-6 email provider | Adapter parts done; contract conditions open (L10-5). |
| N10-7 minimisation and retention | Outbox holds IDs only; device retention done; outbox retention open (L10-6). |
| N10-8 CAN-SPAM / CalOPPA | Done (transactional text, footer links, From/Reply-To from config, no SMS). |
| N10-9 wording | Done (weekly-summary note; no duty-to-claim wording). |

## 5. Questions for the human lawyer

1. Is holding competitive alert email during quiet hours (L10-4) acceptable to the university,
   or does it want staffing email sent immediately in all cases?
2. Must a person removed from the platform be told by email (L10-2), or is the sign-in screen
   enough notice under Unit 11 Art. 26.2?

## 6. Sources

As cited in the 2026-12-16 T2-009/010/011 spec pre-review and earlier reviews (34 CFR 99;
15 USC 7701, 16 CFR 316; Bus. & Prof. 17529.5, 22575; UAW 4123 Unit 11 Art. 26.2). Not
re-checked on the web today.
