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

## Round 3 re-check — 2026-12-16

Reviewer: Legal and compliance team (Claude Opus, fresh session). **Not legal advice.** PR #9,
branch `phase2/t2-010-notifications` at `f44f310`, read in a fresh worktree against decision T-51.
Tests run: `engines/notifications`, `apps/functions/src/notifications*`, `packs/proctoring`
(32 files, 273 tests), all pass. No code was changed.

**Verdict: Not ready to merge. One new High (L10-10).** Every L10 item is closed or properly
tracked. Fix L10-10, then the PR may merge with the Mediums below as go-live items.

### Earlier findings

| # | Status | Evidence / remaining gap |
| --- | --- | --- |
| L10-1 (H) | **Closed** | `keepAndMove` always writes `slot.moved` (`engines/booking/change-slot.ts`); `[R-EXM-018] tells each assignee of a room-only change` drives a real Calendar `adminUpdateEvent` + Booking `applyEventChange` and checks the payload against the event catalog; Notifications maps `slot.moved` to required `shift_changed`. |
| L10-2 (M) | **Closed** | `toPerson` saves `emailOf` (no status check) on `allowInactive` messages; the sender uses that snapshot for a former member, email only; the 30-day sweep deletes it (R-NOT-028). |
| L10-3 (M) | **Closed for one page; residual L** | Crypto Fisher–Yates per page plus a random `sendAfter` within 1 s before job creation; ties sort by hashed message ID. Pages are still taken in person-ID order and the sender runs on its own, so on a unit over 200 workers the sender can send page 1 before page 2 is queued. Accept for the SDSU pilot; before a larger unit, release a competitive job's messages only once the job is done (L10-3b). |
| L10-4 (M) | **Closed** | `planDelivery` holds push and email of a competitive alert in the org window; see R-NOT-022 below. |
| L10-5 (M) | Tracked | HANDOFF go-live list (feed token in request logs, provider DPA / tracking, UI warning); R-NOT-024 correctly `designed`. |
| L10-6 (L) | **Mostly closed** | Daily sweep of finished messages after 30 days; `category` set. Legal holds are not checked by the sweep; acceptable while outbox holds IDs only, but add the hold check in the Retention task. |
| L10-7 (L) | **Closed** | No re-offer or host notice for `event_cancelled`; Calendar emits no `slot.reopened` for a cancellation (R-NOT-031). |
| L10-8 (L) | **Closed** | `person.removed` deletes the feed pointer and the hashed feed doc, and all devices. A re-added person needs a new link. Per-instance rate limit noted in T-51 as a go-live limit. |
| L10-9 (L) | **Open, not tracked** | T3-001 does not mention device re-registration on start/sign-in or `devices.unregister` on sign-out. Add it to T3-001. |

### New findings

| # | Risk | Finding | Required change |
| --- | --- | --- | --- |
| L10-10 | **H** | `membershipChanged` sends the required, unmutable `removal_notice` whenever `roles` lacks `worker`, including `active: true` grants. Identity emits `membership.changed {roles:['host'], active:true}` when a professor is imported or given a role, so **every professor added, and any non-worker admin whose roles change, gets "Your proctoring access in {unit} for {term} ended on {date}"**. The test `tells a person who lost the worker role…` asserts this (event `a`). It is a false statement about a person's status in a notice that exists for Art. 26.2 notice. | Send only when a worker role was actually lost: `active: false` for a membership that held `worker`, or a role change whose previous roles included `worker` (Identity adds `previousRoles`, or Notifications reads its own record). Replace event `a` in the test with a negative case. Tag R-NOT-023. |
| L10-11 | M | The removal date is wrong by one day in US time zones. The handler stores `endedOn` as the UTC date (`YYYY-MM-DD`); `removalSlots` parses it as UTC midnight and formats it in the org zone, so `2026-12-16` shows as "Tue, Dec 15" in Los Angeles (checked with Node). The facts test passes a full instant, so it does not catch this. | Store the removal instant (ISO time) and format it in the org zone, or format the date-only value with `timeZone: 'UTC'`. Test with a date-only value and a US zone. |
| L10-12 | M | `contest_decided` renders `Outcome: upheld`. In Attendance, `upheld` means the no-check-in record **stays**; a worker reads "upheld" as "my contest was upheld". A worker misled into thinking they won could miss a university grievance or timesheet deadline. | Fixed sentences per outcome: `present` → "Your correction request was decided: you are now recorded as present." `upheld` → "Your correction request was decided: the record stays as no check-in. This is not a timesheet and does not replace any university process." Tagged template test. |
| L10-13 | M | A-1 / A-4 partly done: the unit admins get one reminder 24 h before decide-by. There is no notice when a contest is opened, no reminder 3 days before, no escalation to the org admin and no notice to the worker when decide-by passes. A host confirmation that makes a contest `moot` does not cancel the reminder (L). | Before go-live: a required `contest_opened` notice to the unit's admins (naming no one), the reminder at 3 days before decide-by, and at decide-by an escalation to the org admin plus a notice to the worker; never decide automatically. Cancel the reminder on a host confirmation too. |
| L10-14 | L | A required notice that fails at send time (for example a facts read that throws) ends as `failed` after 5 attempts with only a plain log line, not an "ops alert". | Covered by the go-live failed-message monitoring alert (T-43); make sure it includes required kinds. |

### A-1 attendance notices, word for word

- **`no_checkin_recorded`**: the engine default is Legal's A-1 sentence word for word, with
  `{what}` = "{course}, {day}", `{confirmBy}` = end + 24 h and `{contestBy}` = `contestUntil` from
  Attendance, both in the org zone. No proctoring words appear, so no pack override is needed.
  `fillCopy` refuses a missing value, so no half-filled notice goes out. The push title and email
  subject stay content-free. **Matches.**
- **`checkin_by_host`**: required, sent only for method `host`. **Matches.**
- **`contest_decided`**: required, but the outcome wording is misleading (L10-12).
- **`contested` to admins**: only the decide-by reminder exists (L10-13).

### I9-2 removal text and the fallbacks

`packs/proctoring/copy.ts` matches row 34 word for word, with `{dates}` renamed `{shifts}`. The
engine default only drops "proctoring" (R-NOT-034). This is fine.

**Ruling on the fallbacks: acceptable for merge, not for go-live (Medium, L10-15).**
- "the current term" is true, but vague. Removals are scoped to one roster term (T-41), so the term
  is always known when a removal happens. The roster-removal task must emit `termId`.
- "see your calendar in the app" is **not true for the common case**. A person removed from their
  last unit has status `removed`, their refresh tokens are revoked, and their feed link is deleted
  (L10-8), so they cannot see any calendar. Their per-slot `shift_released` emails also say only
  "Open Scheduler to see it". The removed person therefore never learns which shifts were released.
  Released slots are not restored automatically, so a mistaken removal cannot be checked or fixed
  without that list.
- **Required before any organization goes `active`:**
  1. The roster-removal event carries `termId` and the released shift days and times, and the
     notice lists them.
  2. Until then, the fallback must be true. Use "all your upcoming shifts in {unit}" (true because
     Booking releases a person's future slots in that unit). Never send "see your calendar in the
     app" to a person whose status is `removed`.
  3. `shift_released` to a former member puts the shift's day and time in the email body, which
     N10-1 allows because the email goes to their own address.
  4. Fix L10-11 (the wrong date).
- A-11 (how a departed worker asks for an attendance correction) stays with the Import task.

### Other checks

- **R-NOT-022 (quiet hours) is fair between night and day readers.** A competitive alert uses only
  the organization's window. Personal hours are ignored. Push and email are held together and
  released at the same instant. The urgent exception (start within 24 h) applies to both channels
  and to everyone, so a night reader gains nothing over a day reader. Only non-competitive email
  goes at once, and nobody races for it. Two notes:
  - The comment on `pushHoldUntil` still says "Email is never held". Update it (nit).
  - The urgent exception still favours whoever is awake. That is the trade-off R-NOT-022 states.
    Lawyer question 1 still applies.
- **Shuffle is sound.** `node:crypto` `randomInt` Fisher–Yates is unbiased (`pick(i+1)`). Tests
  check that the result is a permutation, that crypto is the default, and that the order is not ID
  order. Residual L10-3b above.
- **Dead-letter handling is sound.** A payload that cannot build a notice is marked processed and
  parked in `deadLetters`. The record holds the type, a reason code and a time, with no payload.
  Clients cannot read it (rules `false`), an "ops alert" log line is written, and the buffered
  transaction leaves no partial messages behind. Other errors are rethrown and retried. There is no
  retention rule for `deadLetters`, but they hold no personal data.
- **Feed-token revocation is sound.** See L10-8. While a person keeps another unit, the feed stays
  and serves only their own assignments.

### Required before merge

L10-10. Mediums L10-11, L10-12, L10-13, L10-15 must be closed before any organization goes
`active`. L10-3b, L10-6 (holds), L10-9 and L10-14 are Low.

## Round 4 re-check — 2026-12-16

Reviewer: Legal and compliance team (Claude Opus, fresh session). **Not legal advice.** PR #9,
branch `phase2/t2-010-notifications` at `673d323`, read in a fresh worktree against decision T-58.
Tests run: `engines/notifications`, `engines/booking`, `engines/identity`,
`apps/functions/src/notifications*`, `apps/functions/src/booking-handlers*` and `packs/proctoring`
(97 files, 585 tests). All pass. No code was changed.

**Verdict: no open High. The PR may merge.** The Mediums below are go-live items.

### Round 3 findings

| # | Status | Evidence / remaining gap |
| --- | --- | --- |
| L10-10 (H) | **Closed** | Notifications no longer reacts to `membership.changed`. Identity sends `previousRoles` on grants (`people.ts`, `units.ts`) and on removal (`removal.ts`, which sends the actual prior roles). Booking's `losesWorkerRole` needs `worker` in `previousRoles` and then either `active: false` or `worker` gone from `roles`. An event without `previousRoles` is never treated as a loss. Only a real loss calls `releaseAllForPerson`, which emits `person.shiftsReleased`, which sends the notice. The tests cover a host imported, a unit admin granted, admin roles changed, a worker role lost, and a worker role lost while the person stays an admin. |
| L10-11 (M) | **Closed** | `endedOn` is the full ISO instant, shown in the organization's time zone. |
| L10-12 (M) | **Closed** | One fixed sentence per outcome, exactly the wording Legal gave. An unknown outcome fails closed. "Upheld" is never shown. |
| L10-13 (M) | **Closed** | Unit admins get `contest_opened` at once, naming no one. They get reminders 3 days and 1 day before the decide-by time. At decide-by, org admins get `contest_escalated` and the worker gets `contest_overdue`. Everything queued is withdrawn when the contest is corrected or a host confirms. Nothing is decided automatically. |
| L10-15 (M) | **Closed, with two residuals** | The removal notice comes from `person.shiftsReleased`. It names the real term and lists the released start times, or "None". "See your calendar in the app" is gone. The pack text still matches I9-2. Residuals: (a) L10-16 below; (b) when no slot was released, the term is taken from the membership event's `termId`, which Identity does not send yet. The notice then reads "the current term". That is true, so it is Low, but the roster-removal task (T2-009) must pass `termId`. |
| L10-6 (L) | **Closed** | The sweep never deletes a message under a hold whose category is `notifications`, or which has no category, for that recipient or for everyone. An unreadable organization is skipped, and more than 200 holds hold everything. Remaining Low: a hold on a **person** in another category (for example `attendance`) should also keep that person's notices. The `legalHolds` path must be aligned with the Audit engine's `LegalHold` before go-live. |

### New findings

| # | Risk | Finding | Required change (go-live) |
| --- | --- | --- | --- |
| L10-16 | M | `shiftDates` returns "None" when the source `person.shiftsReleased` event cannot be read. A missing or unreadable event would make the notice say falsely that no shifts were released. | Fail closed: throw when `source` is missing or its `startsAt` is not an array, so the message retries and then fails (and the L10-14 alert fires). Add a tagged test. |
| L10-17 | M | `contest_decided` and `contest_overdue` are not `allowInactive`. A worker who leaves the roster during the 21-day contest window (A-11) never hears the outcome or that the decision is overdue. | Mark both `allowInactive` and save the address on queueing, as `removal_notice` does. Add a test with a person who has been removed. |

### Rulings asked for

1. **`contest_overdue` wording: not approved as written.** It doesn't say that someone has been
   told, or where the worker can turn. Use this text, word for word:
   > "Your correction request was not decided by its due date. Your record is unchanged, and
   > nothing is decided automatically. Your organization's administrators have been told. If you
   > have questions, contact your coordinator. This is not a timesheet and does not replace any
   > university process."

   The admin texts (`contest_opened`, `contest_escalated`) are approved. For consistency,
   `contest_decide_by` should say "correction request" instead of "contest" (nit).
2. **`shift_released` to a former member: yes, it must include the shift's day and time.** The
   person can't sign in, so "Open Scheduler to see it" leaves them with nothing. N10-1 allows the
   detail because the email body goes to their own address. The push title and subject stay fixed.
   Add this line to the email body, word for word:
   > "Shift released: {course}, {day}, {time}. If this is a mistake, contact your coordinator."

   Showing it to active members as well is acceptable. The builder may instead suppress
   `shift_released` for a former member when the same removal's `removal_notice` lists that shift.
   Either way, every released shift must be named in an email the person can read. Go-live item.
3. **L10-14 monitoring alert: go-live only, not merge.** Merging to main sends nothing to real
   people. A required notice that fails is kept as `failed` and is not lost. The alert must cover
   every `required` kind and be live before any organization goes `active`. Together with L10-16,
   it is what makes a notice that fails closed visible.

### Go-live list from this review

L10-14, L10-15(b), L10-16, L10-17, the `contest_overdue` wording, the `shift_released` detail,
the alignment of the `legalHolds` path, and the earlier L10-5 items. Low: the person-subject hold
in any category, and L10-3b is now closed by the release gate (`releasedAt`).
