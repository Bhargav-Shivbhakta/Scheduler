# T2-012 — Read callables: the server API behind the ISA screens

- **Owner:** CTO (spec)
- **Builder:** Development team (Claude Sonnet)
- **Verifier:** fresh Opus session. It covers claim transactions, FERPA hours reads and sign-in-dependent pages, which makes it security-critical.
- **Legal:** pre-review done (`docs/legal/reviews/2026-12-17-T2-012-017-spec-prereview.md`, no High), its changes folded in by T-71; then a build review
- **Status:** specified 2026-12-17. Engines T2-002 to T2-013 are merged on main, and Legal's pre-review is folded in, so the build can start.

## Goal

The ISA screens of T3-001 work against real Cloud Functions on staging. Every callable in `T2-012-read-callables-contract.md` exists and is wired to the merged engines, with its contract conflicts settled. The web app gets an HTTP adapter that replaces the mock when built with `VITE_API_MODE=http`.

## Sources

- Contract: `docs/tasks/T2-012-read-callables-contract.md`, and `apps/web/src/api/types.ts` (`Contracts`)
- Decisions: P-42, P-43, P-44, P-46, P-52, P-53, P-56 (5), T-47, T-57 (10), T-60 (4), T-63, T-65 (3), T-66, T-67 (1), T-15
- Feature register: CL-04..CL-31, HR-04..HR-13, CN-*, NT-11..NT-14, AP-01, RT-09
- Engines (public `index.ts` only): Booking (`claimAny`, `requestOverCap`, `readOwnShifts`, `readSlotShift`, `holdSlot`, `releaseSlot`, `eligibleAmong`), Hours (`readOwnWeek`), Attendance (`checkIn`, `contest`, `readOwnCheckin`), Calendar (`parseEventPath`, busy), Notifications (`readPrefs`, `updatePrefs`, `rotateFeedToken`, devices), Reporting (`mySummary`, `publishExport`), Rules (`weekKeyFor`, `checkEligibility`)
- `docs/process/build-checklist.md`: every item. Items 1–8, 16–18, 23, 33, 35, 43, 49, 54 and 55 apply most.

## Settled contract conflicts (confirmed by the CTO, T-70)

| # | Conflict | Ruling |
| --- | --- | --- |
| C1 | `slots.claim` options | The web name `slots.claim` maps to the deployed `slots-claimAny`. Its input is `{eventPath, notEnrolledConfirmed?: true, overCap?}`, and nothing else is accepted. **Order of steps:** (1) validate the input; (2) if `notEnrolledConfirmed` is present, store the confirmation in **its own transaction** first (CL-07), so it survives a lost race; (3) with `overCap`, call Booking `requestOverCap(ctx, eventPath, overCap)` and return `state: 'requested'` with `expiresAt`; without it, call `claimAny`. A claim that would go over 20 h without `overCap` stays `NEEDS_OVER_CAP_REQUEST` with the numbers. |
| C1a | P-42 server enforcement | **New in Booking:** inside the claim transaction and inside `requestOverCap`, the caller's own confirmation document is read. If it is missing, the claim is refused with `NOT_ENROLLED_CONFIRMATION_REQUIRED`. This check runs **after** the imported `ENROLLED_IN_OFFERING` block (checklist 10), so a worker who is enrolled is never offered the question. The document is `orgs/{o}/people/{p}/enrolmentConfirmations/{offeringId}__{termId}` with `{offeringId, termId, confirmedAt, textVersion: 'enrol-v1', category: 'enrolmentConfirmation'}` (TR-12). It holds a yes only, and the person's own document is the only one read. A `textVersion` the server does not know is refused with `INVALID_INPUT`. **The confirmation is an education record (TR-11): owner-only reads, included in `reports.myRecords`, and its write is audited.** **No coordinator, host, org admin or platform owner sees it in any screen, list, summary, CSV or callable; only the server uses it (TR-13).** **Retention (TR-12):** kept as long as the longest-kept booking record for that person, offering and term, or the term's end if there is none, and never deleted before the university sets a schedule (T-23, R-PRV-010); in a trial org the purge deletes it. The category is added to the retention schedule list in R-PRV-010's notes. |
| C1b | Over-20 payload | `overCap` is `OverCapConfirm`: `reasonCode` ∈ `REQUEST_REASONS`, `otherCampusJob` 'yes'/'no', `confirmedMaxGradingMinutes` as a whole number from 0 to 1200, and `confirmationTextVersion` = `worker-v1`. Any other version is refused (Legal C-13). It goes to Booking unchanged. In a `kind: 'trial'` org over-20 requests are off (L3-10): `overCap` is refused with `NOT_AUTHORIZED` and the screen shows "Over-20 requests are off in this trial." (`admin.overcap.trialOff` text). The separate `overcap-request` callable stays for T3-003. |
| C2 | `attendance.contest` | Input `{checkinPath, reason}`, where `reason` ∈ `CONTEST_REASONS`. Output `{checkinPath, decideBy}`; the screens read `checkinPath` only. |
| C3 | `attendance.checkIn` | The engine is not changed. The web contract changes from `checkedInAt` to `at: string \| null`, plus `existing`. `at === null` means "not checked in". The screens and the mock are updated. |
| C4 | `hours.mine` | Input `{weekKey?}`. See "hours.mine" below. |
| C5 | Device token | The server stays `^[A-Za-z0-9_:.-]{20,4096}$`. The mock token becomes `mock-fcm-token-000000000000` (27 characters). The production gate still looks for the `mock-fcm-token` prefix (R-SEC-060). |
| C6 | `Date` header | Callables are served **same-origin** through Firebase Hosting rewrites, `/api/<functionId>` to the function. A same-origin answer exposes `Date` without CORS. Hosting `headers` set `Cache-Control: no-store` and `Access-Control-Expose-Headers: Date` on `/api/**`, which also covers a cross-origin dev setup. A staging smoke test asserts `Date` is present, `Cache-Control` is `no-store`, and `Age` is absent or 0. |
| C7 | Change-notice page | The route is `#/notices/{unitId}/{eventId}`, with no token and no person ID in it. If nobody is signed in, the page goes to sign-in and comes back afterwards (`returnTo`: internal `#/` paths only, kept in memory, used once, SI-15). It calls `notices.change {eventPath}`. That answer goes only to a current host of the event's offering, or to a worker with an assignment on the event (assigned, checked in, or released by this change). Everyone else gets `NOT_AUTHORIZED`, and an unknown event gets the same answer, so the call does not reveal whether an event exists. The answer holds the old and new times and rooms and the course and exam title, and nothing else. **Page copy (TR §5.7, word for word):** title "This exam has changed"; body "{course} {exam title}. Was: {old time}, {old room}. Now: {new time}, {new room}."; if the caller was released by the change, "Your spot was released because of this change. It does not count as a late drop."; refused or unknown: "You can't view this notice." (the same sentence for both). R2-7 closes when built (TR-15). |

## Callables (deployed names in brackets; `apps/functions` only, ≤ 200 lines a file)

Every callable runs with `enforceAppCheck: true`. Each one: `resolveSessionChecked` (a revoked token fails), the org taken from the claims, every path parsed and required to belong to that org, role and ownership checked, input read once from a deep copy (checklist 3), and typed errors through `guardWith`.

1. **`slots.listOpen`** [`slots-listOpen`]. Input `{}`. `units` is the caller's own active worker units from the claims, with names from `orgs/{o}/units/{u}`. `exams` are locked, not started, not cancelled events in those units that have at least one open, unheld slot. There are at most 200, soonest first, with `startsAt` in [now, now + 14 days]. `spotsLeft` counts open slots with no live hold. A held slot counts as taken for everyone except its holder (checklist 35). `eligibility` comes from one `eligibleAmong` read for the caller (≤ `MAX_ELIGIBILITY_SLOTS`), and `reason` is the API code. `location` comes from `orgs/{o}/locations/{id}`; with no locations data, `mapUrl` is `''` and the screen hides the map link. `surveysEnabled` comes from the org flag (P-30, off), and `pendingSurveys` is 0 while the flag is off. `holdSlotPath` is null unless surveys are on and a survey is pending. Snapshot reads only; no transaction.
2. **`slots.listMine`** [`slots-listMine`]. Input `{}`. The caller's own shifts through `readOwnShifts` for slots with `endsAt ≥ now − 7 days`, at most 100. `noCheckin` comes from `readOwnCheckin`. `move` comes from the slot's `moved` state, and `request` from the caller's own over-20 request. `change` is present when the event changed after the claim and the caller has not opened the notice, until the exam ends. `outcomes` are the caller's own requests that ended in the last 7 days (OC-15 proposal).
3. **`slots.claim`** [`slots-claimAny`]: C1. Output `{slotPath, state, existing, expiresAt?}`.
4. **`slots.drop`** [`slots-drop`]: `releaseSlot`, output `{slotPath, late}`. A requester withdrawing goes to `withdrawOverCap`.
5. **`slots.resolveMove`** [`slots-resolveMove`]: `release` goes to `releaseSlot` (reason `moved_over_limit`, never late). `keep` goes to `requestOverCap` on the same slot with the C1b payload.
6. **`slots.hold`** [`slots-hold`]: unchanged.
7. **`busy.list`** [`busy-list`]: the caller's own blocks, at most `MAX_BUSY_BLOCKS`. The weekday is **ISO 1–7** on the wire; the web app changes from 0–6 (AP-06).
8. **`attendance.checkIn` / `attendance.contest`** [`attendance-checkIn`, `attendance-contest`]: C2 and C3.
9. **`hours.mine`** [`hours-mine`]: below.
10. **`prefs.get`** [`prefs-get`]: `readPrefs`, plus `calendarFeedActive`. **`prefs.update`** is unchanged. Muting a required type is refused (P-60).
11. **`calendar.rotateToken`** [`calendarFeedToken-rotate`]: unchanged. The URL is shown once and never logged. **`calendar.revoke`** [`calendarFeedToken-revoke`, new]: deletes the token hash and returns `{revoked: true}`. It is idempotent.
12. **`devices.register` / `devices.unregister`** [`devices-register`, `devices-unregister`]: unchanged. The web app calls `unregister` before sign-out (T2-017).
13. **`notices.change`** [`notices-change`, new]: C7.
14. **`reports.mySummary`** [`reports-mySummary`]: used by My hours for the selected week's punch notes, so the week bounds come from the server (HR-13). The web app stops building a week as 7 × 24 h.
15. **`reports.myRecords`** [`reports-myRecords`, new] (**R-RPT-020**). Input `{}`. It builds the caller's own records as a CSV and publishes it with `publishExport`: a signed link of at most 15 minutes, file deleted at 24 h, with a destruction record. The records are enrolment confirmations, the enrollment-match flag per offering (yes/no only), booking records, ledger entries per week, check-in records and their contests, and own over-20 requests. There are no other people's names and no host notes. It is an inspection disclosure (FERPA 99.10): a `ReadEntry` with basis `self`. Limits: 1 per 10 minutes per person (`RATE_LIMITED` with seconds) and 10 000 rows. Over the row limit it returns `INVALID_INPUT`, and the runbook covers the manual path. The screen is More → Privacy → "Download my records".
   - **Formula escaping (TR-14).** Every text cell is escaped: a value starting with `=`, `+`, `-`, `@`, tab or CR gets a leading `'`. Test: `[R-RPT-020] escapes formula-leading cells`.
   - **Copy (TR §5.6, word for word).** Screen: "Download my records" — "Get a file of everything the app holds about you: your shifts, hours, check-ins, requests and "not enrolled" confirmations. The link works for 15 minutes, and the file is deleted after 24 hours. You can do this once every 10 minutes." CSV notice row (first row after the header): "Your records from Quarters, created {date time zone}. Hours here are not official; your HR timesheet is the record. To ask for a correction, contact your department coordinator." In a trial org, add: "Trial data, deleted on {TRIAL_END_DATE}." Rate limit: "You can download your records again in {seconds} seconds." Too many rows: "Your records are too large to download here. Contact {PRIVACY_CONTACT} and we will send them." Screen and CSV use the "not enrolled" confirmation wording consistently (TR-14).

### hours.mine (P-53)

- The input is `{weekKey?}`. With no week key, the server computes the current week: `weekKeyFor(now, org.timeZone, policy.workweekStartDay)`.
- Only four weeks are allowed: last week, this week and the next two. Any other week key, or an invalid one such as 2027-W53, is refused with `INVALID_INPUT`.
- It calls `readOwnWeek(ctx, weekKey)` once. It maps the ledger to `HoursByUnit` and adds `{weekKey, weekStart, weekEnd, weeks: [{weekKey, weekStart}] ×4, current}`.
  - `weekStart` and `weekEnd` are UTC instants of the org's local midnights, so a DST week is 167 h or 169 h long.
  - `limitMinutes` comes from org policy and never from a default (checklist 2).
  - The unit names are the caller's own units only. A ledger entry for a unit the caller has since left is shown as "Other department" with its minutes, and never with that unit's name (CTO to confirm).
- **The read is audited.** Each call writes one `ReadEntry` with basis `self` and the week key, and no minutes.

## Web HTTP adapter (`apps/web/src/api/http/`)

- `FUNCTION_ID: Record<CallableName, string>` maps every web name to its deployed ID. A test imports `apps/functions/src/index.ts`'s export tree and fails when an entry has no deployed function.
- The transport posts to `${VITE_FUNCTIONS_URL || '/api'}/${FUNCTION_ID[name]}`. It sends the Firebase ID token and the App Check token (`X-Firebase-AppCheck`), and uses `cache: 'no-store'`. The timeout is 10 s (claim 15 s), after which it throws `NETWORK`.
- It reads `error.details.appCode` first, then `error.message`. Only codes in `ERROR_CODES` are kept; anything else becomes `UNKNOWN`.
- Server time: the existing `serverTimeOf` and `clock.sync`, ignoring `Age > 0`, with the ±10 min clamp (T-67).
- `bootstrap-http.ts` uses the Firebase Auth adapter from T2-017 in place of `createUnconfiguredAuth`. No mock code reaches the build (`check:production`).

## Small behaviours (CLAUDE.md; each one is a tagged test, and the verifier checks each)

**Expiry and timeouts:** a hold lapses at `until`; the exact `until == now` reads as lapsed (checklist 13). An over-20 request expires per P-40, and `OVER_CAP_TOO_LATE` applies under 1 h. The change badge clears at exam end. The export link lasts ≤ 15 min. The callable timeout is 10 s (claim 15 s). An ID token older than 1 h is refreshed once, and a second `SESSION_EXPIRED` goes to sign-in (SI-13).

**Empty:** `units: []` is a valid answer, not an error. `exams: []` and `slots: []` give the screens' empty states. A week with no ledger returns zeros and the real `limitMinutes`. `busy.list` with no blocks returns `[]`. `myRecords` with no rows still returns a CSV with its header and notice row.

**Loading:** each list callable answers in under 1.5 s at p95 for 200 exams on the emulator. It is measured and printed, and is not a hard gate (checklist 22).

**Offline:** when `navigator.onLine` is false, the adapter throws `NETWORK` without sending, and the offline banner shows (AP-01). No write is queued for later. A claim is never retried silently after the network comes back.

**Error:** every refusal is one fixed code. The raw message is never shown (checklist 41). An unknown code is `UNKNOWN`. A Booking `BUSY_RETRY` gets two retries in the client (CL-11), and none on the server.

**Double taps and retries:** a second `slots.claim` for the same exam returns `existing: true` and the same slot. A repeated confirmation write is a no-op, and its audit entry is written once. A repeated `contest` returns the same `decideBy`. `calendar.revoke` twice returns `revoked: true` both times. `devices.register` with the same token is idempotent.

**Two devices:** two devices claiming the same exam end with one assignment (R-CLM-019), and the other device gets `existing: true`. A confirmation given on one device is honoured on the other. Two devices showing different weeks of `hours.mine` each get their own week. A rotate on one device makes the other device's feed URL stop working.

**Time zones and DST (P-56 (5)):** every time on the wire is UTC ISO-8601. `weekKey`, `weekStart` and the "current week" use the org's IANA zone, never the server's or the device's. The tests cover:
- the spring-forward week 2027-03-08 to 03-14 (167 h) and the fall-back week 2026-11-02 to 11-08 (169 h)
- a slot from 23:30 Sunday to 00:30 Monday, which counts in the week of its start (CL-20)
- a device in Asia/Kolkata
- a device clock 5 minutes fast against the `Date` header
- `hours.mine` called at 23:59:59 Sunday and 00:00:00 Monday local time

**Races:**
- A worker reads `listOpen` and then claims, but the slot was taken in between: `SLOT_TAKEN`, and the list reloads.
- A claim is made while the exam changes (`EVENT_CHANGING`).
- A hold lapses during a claim.
- The confirmation is stored but the claim loses: the next claim needs no question.
- A membership is removed between two calls: the next call fails with `NOT_AUTHORIZED` within the token revocation check.

**What each role sees:**
- A **worker** sees only their own units, slots, hours and records.
- A **host** gets `notices.change` for their own events only.
- A **unit admin** gets nothing new here, because their reads stay in Reporting and Booking admin reads. They never see a not-enrolled confirmation (TR-13); a test asserts no admin read or report contains one.
- The **platform owner** is refused by every callable in this task (P-37).
- A **worker in two units** sees both in `units`, and never a third.

**Audited:** the confirmation write (`enrolment.confirmed`, subject = the caller, the offering and term, no free text). Every `hours.mine` and `myRecords` read (a `ReadEntry`). A refused hours read is logged too (checklist 16). Claims, drops, holds and check-ins keep their existing audit entries. List reads of public event data are not audited.

**Limits:** `listOpen` returns at most 200 exams and `listMine` at most 100 slots. Every query has a `limit` and a composite index (checklist 23, 37). The claim rate limit is unchanged at 10 per 10 s. Read callables allow 60 per minute per person (`RATE_LIMITED`). `myRecords` is limited to 1 per 10 min. Input bodies are limited to 8 KB.

## Security rules

- The browser never writes to Firestore. Every state change in this task, including the confirmation write and the token revoke, is a callable that writes its audit entry in the same transaction.
- **Org check:** every path is parsed and its `orgId` must equal the claims' org. **Unit check:** the caller must hold the role in that unit. **Ownership:** own documents only, by `pid` from the session and never from the input.
- **FERPA least access:** hours, check-ins, booking records and enrolment confirmations go to their owner only. The confirmation is never shown to the coordinator (TR-13), unlike hours and check-ins, which the coordinator reads through Reporting's audited reads. No list selects on another person's documents (checklist 23, 33). `listOpen`'s `spotsLeft` reveals no person.
- **Firestore rules:** clients are denied read and write on `enrolmentConfirmations`. A rules test proves it.
- **Logs:** a callable logs its name, the typed code and a duration only. No paths with person IDs, no tokens, no feed URLs (R-PRV-014).

## Rule IDs to add (`docs/rules/rules.yaml`; Rule Inspector)

R-CLM-039 (P-42 confirmation enforced in the claim and the over-20 request), R-CLM-040 (confirmation stored in its own transaction before the claim, kept on a lost race), R-CLM-041 (`slots.claim` routes `overCap` to the request path; unknown text versions refused), R-HRS-067 (`hours.mine` four-week window in the org zone, with DST-length weeks), R-HRS-068 (hours units named only for the caller's own units; audited self read), R-SEC-061 (callables same-origin, `Date` exposed, `no-store`), R-SEC-062 (change-notice access: hosts and affected assignees only, the same answer for unknown events), R-RPT-020 (own records export, as already planned), R-UX-053 (every web callable maps to a deployed function).

## Tests (tag each with its ID)

- A unit test per callable for input validation: missing, extra, wrong-type and oversized fields (checklist 1).
- Claim with the real Booking engine on the emulator:
  - without the confirmation: refused
  - with it: assigned
  - enrolled per the import: refused before the question
  - lost race: the confirmation is kept
  - `overCap`: requested
  - unknown version: refused
- `hours.mine`: every allowed week, a fifth week refused, 2027-W53 refused, DST weeks, midnight crossings, a left unit shown as "Other department".
- `notices.change`: host, assignee, released assignee, another worker in the unit, another unit, an unknown event (the same answer as refused), signed out.
- `myRecords`: content (including confirmations), the rate limit, link expiry, deletion record, no other person's data, formula escaping, the notice row (and the trial line in a trial org).
- Confirmation: `category: 'enrolmentConfirmation'`; no unit-admin, host or owner read path returns it; retention follows the booking record.
- Firestore rules tests for the new collections. The adapter's `FUNCTION_ID` completeness test. A staging smoke test of the headers (C6).
- Web: the mock is updated to the new shapes (C3, C5, ISO weekday), and every screen state is in `e2e/screens.ts` (checklist 42).

## Legal required changes (folded, T-71)

From `docs/legal/reviews/2026-12-17-T2-012-017-spec-prereview.md` (no High): TR-11 (M) C1a education record, owner-only, in `myRecords`, audited · TR-12 (M) C1a category `enrolmentConfirmation` and retention tied to the claims it supports · TR-13 (M) C1a, security rules and roles: the coordinator never sees the confirmation (the privacy-notice row is Legal's next draft) · TR-14 (M) §15 formula escaping, notice row and screen copy · TR-15 (L) C7 page copy, R2-7 · TR-16 (L) none. From the T3 pre-review: L3-10 over-20 refused in trial orgs (C1b).

## Done when

- Every callable in the contract runs on the emulator, wired to the real engines, with all tests green, engine coverage at or above 90%, and the Rule Inspector green.
- The web app built with `VITE_API_MODE=http` signs in and completes a claim, a drop, a check-in, a contest and `hours.mine` on staging: **T2-017 completes this line** (decision T-80). T2-012 ends at one injectable auth and App Check seam (`apps/web/src/auth/seam.ts`), and the release gate fails any build that still uses the unconfigured sign-in.
- The verifier's report is in `docs/verification/`, and the Legal review is in `docs/legal/reviews/` with no open High.
- The contract file is marked "settled by T2-012". HANDOFF.md and CHANGELOG are updated.
