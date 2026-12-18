# T3-002: Professor (host) screens

- **Owner:** CTO (spec)
- **Builder:** Development team (Claude Sonnet)
- **Verifier:** fresh **Opus** session for the check-in parts (code screen, Mark present, undo, walk-in, host view: check-in codes are security-critical, CLAUDE.md); fresh Sonnet session for the rest; plus an accessibility pass.
- **Legal:** pre-review done (`docs/legal/reviews/2026-12-17-T3-002-003-spec-prereview.md`, L3-n), folded in by T-71; copy below is Legal's ruling, word for word. A copy review follows the build.
- **Status:** built 2026-12-17 on the mock server (T-84), draft PR awaiting verification and the Legal copy review. Specified 2026-12-17; Legal changes folded (T-71). Items Legal marks *trial* must be built and verified before any tester is invited.
- **Visual polish:** follows the design canvas, which still waits for CEO sign-off. Until then the build uses the approved design system as it stands (tokens, `GlassSurface`, `SlotCard`, `CheckInCode`, `StatusBadge`, `Button`, `TextField`, `WarningBanner`) and nothing else. No new look is invented here.

## Goal

Everything a professor needs on exam day and before it, with the least work (P-02): see check-in open by itself, hand each ISA their own code, mark people present when a phone fails, record a walk-in, confirm attendance when check-in never ran, and post, change or cancel their own exams.

## Depends on (blocking)

| Need | Where | State |
| --- | --- | --- |
| Check-in window start − 15 min to start + 10 min, one +10 min extension, "late" (P-55, P-56, P-66) | T2-016 | Specified, not built. Today the engine opens at start − 30 min (R-CHK-003). |
| `attendance.unconfirm`, walk-in, "Check-in not run" confirmation, host view | T2-016 | Not built |
| Host notice `host_checkin_open` (P-56 (1)) | Notifications | Not built |
| Server time on every answer (`Date`, exposed, `no-store`) | T2-012 contract (T-67) | Specified |
| Real sign-in, trial org, `trial.banner` (P-65, P-67) | T2-017 | Specified |

Until these merge the screens run on the mock server (`apps/web/src/api/mock/`), which must implement the new contracts below exactly, with every error code.

## Sources

- **Decisions:** P-65, P-66, P-67, T-69, T-71, P-02, P-21, P-30 (surveys, score, removal stay off and are not built here), P-39 (removal: out of scope), P-41, P-44, P-47, P-52, P-54, P-55, P-56, P-57, P-59, P-60, P-62, P-64, T-44, T-47, T-56, T-57, T-66, T-67.
- **Feature register:** sections 10 (PC-01..PC-20), 11 (MP-01..MP-10), 12 (NS), 7 (CN-16), 17 (NT) and the 2026-12-17 addendum.
- **Design pack:** API contracts, error table, security rules model.
- **Checklist:** `docs/process/build-checklist.md`, every screen item (41–55): strings only from `strings.json`, `GlassSurface` for glass, the code on a solid surface (R-UX-017, T-57 (6)), one-line labels, approved copy word for word, zone on every time, server-corrected clock.
- **Format and shell:** T3-001 (`apps/web/src/app/*`, `Sheet.tsx`, `api/clock.ts`, `time.ts`, `DeviceTime.tsx`).

## Navigation and roles

- A professor sees three tabs: **Home**, **My exams**, **More** (icon plus one-line word, P-41; T-69).
- A person with several roles (trial testers; a lecturer who is also an ISA) gets a **role switcher** in More and in the sidebar: "View as: ISA / Professor". Each role sees only its own screens (plan: Roles and access). The last role is remembered on the device (no personal data; T-69). The owner, as a tester, holds `worker` only (P-67), so has no professor view.
- Deep links from notices: `#/host/checkin/<eventId>`, `#/host/exams/<eventId>`.

## Screens and states

Every screen has these five states, each with its own sentence and a screenshot: **loading** (skeleton, `aria-busy`), **empty**, **offline** (shell banner plus the screen's own line), **error** (the fixed sentence for the code, never the raw code, with "Try again"), **permission denied** (`NOT_AUTHORIZED`: "This exam isn't one of yours." and a link to Home; it never says whose it is).

| # | Screen | What it shows | Empty state |
| --- | --- | --- | --- |
| S1 | **Home** | Pinned check-in card at the top while any own exam is in its check-in window or awaiting confirmation; then "Today" and "Next 7 days" exam cards (course colour chip, P-41; room and map link) | "No exams in the next 7 days." |
| S2 | **Pinned check-in card** | Exam, room, "Check-in closes at 10:10 AM PST" plus the server-corrected countdown ("8 min left"), a row per ISA with status (text plus icon), "Show codes", "+10 min", "Someone else is here" | "No ISAs are assigned to this exam." with "Mark present" hidden |
| S3 | **Code screen** | Full screen, solid surface. One ISA at a time: display name, QR and 6-digit PIN together (P-21, P-47), "New code in 42 s" bar, next and previous ISA, "Mark present" | All checked in: "Everyone has checked in." |
| S4 | **Mark present** sheet | Person, fixed reason picker (`CONFIRM_REASONS`), confirm; then a 10-second Undo bar (P-54) | — |
| S5 | **Someone else is here** sheet (walk-in, P-59, P-66 (4)) | Step 1: which assigned ISA isn't here. Step 2: find the walk-in by name among the unit's active ISAs. Step 3: `host.walkin.idCheck`, the required `host.walkin.attest` checkbox, `host.walkin.noId`, confirm (see Walk-ins) | No match: "No active ISA in {unit} matches that name." |
| S6 | **Check-in not run** card and **Confirm attendance** sheet (P-57, P-66 (1)) | Shown when the window closed with no code ever shown **and nobody marked present**. If the professor marked anyone present, check-in counts as run: anyone not marked becomes "No check-in recorded", fixable within 24 h, and S6 does not show. Per ISA: "Was here" or "Wasn't here"; deadline end + 24 h | — |
| S7 | **My exams** | Own offerings, each with its exams: date, time, room, state (Posted, Locked, Check-in open, Done, Cancelled), slots filled "2 of 3 ISAs". Post, change, cancel | "No exams posted for {course} yet. Post one." |
| S8 | **Exam editor** sheet | Kind, date, start, end, room(s), in person, extra ISAs; pre-filled from the class meeting (plan) | — |
| S9 | **Exam detail (read view)** | Assigned ISAs' display names, check-in status and time for this exam only, and `host.checkin.afterStart` where Lateness allows; the audited host view below | "No ISAs have claimed a spot yet." |
| S10 | **Notification settings** | Required notices listed and locked; optional ones switchable; quiet-hours line | — |

**Permissions by state of the exam (P-44, R-EXM-014, R-ACC-015, R-EXM-037):**

| When | Change and cancel |
| --- | --- |
| More than 7 days before the start | The professor (any host of the offering) |
| Locked (7 days or less), before check-in opens | Unit admins only. The professor sees "Locked. Ask your department coordinator to change it." and no edit button |
| From check-in open | Nobody. "This exam can't be changed once check-in opens." |
| Cancelled or ended | Read only |

The server decides; the screen only reflects `canEdit` from the answer and never computes it from the device clock.

## Callables

"Exists" = deployed on main; "T2-012" = in `docs/tasks/T2-012-read-callables-contract.md`; **NEW** = in neither.

| Callable | Used by | Input → output | State |
| --- | --- | --- | --- |
| `events.listHosted` | S1, S7 | `{ unitPath?, from, to }` → own events with `state`, `canEdit`, `checkin {opensAt, closesAt, extended, firstCodeShownAt?}`, filled counts | **NEW** |
| `offerings.listHosted` | S7, S8 | `{}` → own offerings with the class meeting for pre-fill | **NEW** |
| `locations.list` | S8 | `{ unitPath }` → rooms with building and `mapUrl` | **NEW** |
| `events.create` / `.update` / `.cancel` | S8 | as in the design pack; cancel takes a `CANCEL_REASONS` code and `version` | Exists |
| `slots.hostSlots` | S2, S7 | `{ eventPath }` → `open`/`assigned`/`checked_in` counts only (T-56) | Exists |
| `attendance.hostView` | S2, S3, S9 | `{ eventPath }` → assignees `{personId, displayName, status, at?, afterStart?}`; writes a disclosure record | **NEW** (see Privacy) |
| `attendance.code` | S3 | `{ eventPath, personId }` → `{ code, qr, validUntil }`; audited | Exists |
| `attendance.extend` | S2 | `{ eventPath }` → `{ closesAt, extended: true }`; once only (`ALREADY_EXTENDED`) | **NEW** |
| `attendance.confirm` | S4 | `{ eventPath, personIds, reasonCode }` | Exists |
| `attendance.unconfirm` | S4 | `{ checkinPath }` → `{ undone: true }`; same host, server time ≤ 10 s (`UNDO_EXPIRED`) | **NEW** |
| `attendance.walkInSearch` | S5 | `{ eventPath, query }` → at most 5 `{personId, displayName}`; limits in Walk-ins; audited | **NEW** |
| `attendance.walkIn` | S5 | `{ eventPath, absentPersonId, walkInPersonId, attested: true }` → `{ walkInPath, state: 'pending_approval' }`; runs every eligibility check (`WALKIN_NOT_ELIGIBLE`, **no reason** to the client) | **NEW** |
| `attendance.confirmNotRun` | S6 | `{ eventPath, answers: [{personId, answer: 'present' \| 'absent'}] }` | **NEW** |
| `prefs.get` / `prefs.update` | S10 | `{ muted[] }` | T2-012 |
| `devices.register` / `.unregister` | S10 | as T3-001 | Exists |

Every answer carries the server `Date` (T-67); countdowns use `createClock` from `api/clock.ts`.

## Privacy and audit

- **Decided (T-69; L3-3).** Hosts have no direct read of `checkins` or `private/assignment` (security rules deny it; a rules test proves it). Hosts read only through `attendance.hostView`. It writes a T-22 disclosure: `subjectIds` = assignees returned, `recipientKind: 'school_official'` (`'trial_participant'` in a trial org), `basis: 'legitimate_educational_interest'` (`'trial_consent'` in a trial org), `purpose: 'exam_supervision'`. Repeat polls by the same host for the same event within 15 minutes with the same subject set increment a `views` count on that record instead of writing a new one. A refused call writes its own entry. The answer never includes contest or correction details (A-10), hold state, hours or other events. The screen polls at most every 15 s while visible and stops when hidden.
- Professors see display names of their own exam's assignees only; never hours, other exams, ratings, score (P-30), hold state (T-56), lateness outside their own exam (P-55 (5)), or any ID number.
- Walk-in: **no RedID or other ID number is typed, stored or shown** (P-59). The screen has no ID field at all; a test asserts it.
- Codes stay in memory only (checklist 43, 49); nothing in the address, storage or console.
- **No-show wording (L3-9).** No screen, string or test fixture shows "no-show", "absent", "missed" or "failed"; the T3-001 copy test extends to `host.*`.
- **Trial org (L3-15).** Every screen shows `trial.banner` in the shell (it does not replace the draft banner); the exam editor shows `trial.editorNote` above Save. Text in `docs/tasks/T2-017-trial-copy.md` §2.
- **Screenshots (L3-18).** Screenshots and e2e run on the mock server with generated names only; never the trial or staging org. A test fails if a screenshot fixture contains an `@sdsu.edu` address.

## Walk-ins (P-59, P-66 (3), (4); L3-4 to L3-7) — *trial*

- **ID check (L3-4).** Step 3 shows `host.walkin.idCheck`, the required checkbox `host.walkin.attest` and `host.walkin.noId`. Confirm stays disabled until the box is ticked. The callable takes `attested: true` and refuses without it. Only `idCheckAttested: true` is stored: no ID type, number, image or note. No RedID or other ID number is ever stored (P-66 (4)). The sheet and callable accept no free text and no number field; a test asserts the payload keys are exactly `eventPath, absentPersonId, walkInPersonId, attested`, and the server rejects extra keys.
- **Refusal (L3-5).** `WALKIN_NOT_ELIGIBLE` carries **no reason** to the client; the reason is kept only in the server audit entry (category `attendance`). The coordinator's notice and A6 say "Not eligible for this shift" with no reason. The mock asserts no reason field reaches the client. Copy `host.walkin.refused`.
- **Search (L3-6).** `walkInSearch` is allowed only from check-in open to the exam's end, for a host of that event; at most 10 searches per host per event (`RATE_LIMITED`); results are display names only (no email, photo or role); each search is audited with the query length, not the query text.
- **Absent ISA (L3-7).** The coordinator's choice for the absent ISA has neither option preselected (T3-003 A6). If "No check-in recorded" is chosen the absent ISA gets the required notice `attendance.noShow` (A-1) and can contest it in the usual 21 days; the walk-in gets a required notice when the hours move to them.
- **Declined walk-in (P-66 (3)).** If the coordinator declines, the walk-in's time is recorded as "worked, not approved", the hours do not move, and the department coordinator handles the case with HR. The app never decides pay. The professor sees only that the coordinator decided.

## Lateness (P-55 (5), P-66 (2), P-30; L3-8) — *trial*, rule R-CHK-035

- **(a)** Shown only for a check-in by the ISA's own code, when `firstCodeShownAt` was before the exam start and the check-in is after it. Never for Mark present, a walk-in or a not-run confirmation.
- **(b)** Wording is factual: `host.checkin.afterStart`, the same text the ISA sees on their own record. Never "late", "tardy", or a warning colour or icon; neutral style.
- **(c)** The professor sees it only on the row of their own exam (S2, S9), for that exam only. The department coordinator also sees it, for her own department's exams only, on the summary row (T3-003, P-66 (2)).
- **(d)** It is a record only. There is **no** lateness count, total, column, sort, filter, Needs-attention item, CSV column or per-ISA history anywhere, and no history across exams in the professor's view. A test scans `apps/` and `packs/` for any aggregation of the late flag.
- **(e)** It changes no score, claim order, eligibility, limit or discipline.


## Constraints

- Follow CLAUDE.md and T3-001's constraints. Branch `phase3/t3-002-professor-screens`, worktree `/home/claude/wt-t3-002`. No new UI dependency unless the design system lacks it (a QR encoder only if `CheckInCode` cannot draw the code; pinned version).

## Exact copy (Legal's ruling, L3 §4.1, word for word)

| Key | Text |
| --- | --- |
| `host.checkin.openPopup` | "Check-in is open for {course} {exam}." |
| `host.checkin.closes` | "Check-in closes at {time}." |
| `host.checkin.left` | "{n} min left" (use "1 min" where `{n}` is 1) |
| `host.checkin.extend` | "+10 min" (accessible name "Keep check-in open 10 more minutes") |
| `host.checkin.extended` | "Extended once. Check-in now closes at {time}." |
| `host.checkin.cantExtend` | "Check-in can't be extended past the exam's end." |
| `host.checkin.closed` | "Check-in closed. You can still mark people present until {date time}." |
| `host.checkin.afterStart` | "Checked in at {time}, after the exam started" |
| `host.code.hint` | "Scan with the {product} app: Check-in → Scan code." |
| `host.code.next` / `.changing` / `.expired` / `.refreshing` | "New code in {n} s" / "Code changing…" / "Code expired — Refresh" (button "Refresh") / "Refreshing…" |
| `host.code.wakeLock` | "Keep your screen on while ISAs check in." |
| `host.code.offline` | "You're offline, so codes can't refresh. Mark present also needs a connection. You can mark people present until {date time}." |
| `host.code.checkedIn` | "Checked in at {time} ✓" |
| `host.code.cancelled` | "This exam was cancelled." |
| `host.mark.title` | "Mark {name} present?" |
| `host.mark.body` | "This records that {name} was here for {exam}. Only mark people you saw here." |
| `host.mark.reasons` | "Phone or device problem" · "Code didn't work" · "No phone with them" · "Other" (maps 1:1 to `CONFIRM_REASONS`) |
| `host.mark.undo` / `.undone` / `.undoExpired` | "{name} marked present. Undo" / "Undone. {name} is not marked present." / "It's too late to undo. Ask your department coordinator to correct it." |
| `host.walkin.button` | "Someone else is here" |
| `host.walkin.step1` | "Which assigned ISA isn't here?" |
| `host.walkin.step2` | "Who came instead? Search the ISAs in {unit}." |
| `host.walkin.idCheck` | "Ask to see their SDSU ID card, or another photo ID if they don't have it. Check only that the photo matches the person and the name matches the name shown here. Ask everyone who comes instead in the same way. Don't type, copy or photograph the card or any number on it, and don't look at other details on it." |
| `host.walkin.attest` | "I saw their photo ID in person. The photo matches this person and the name matches {walkIn}." |
| `host.walkin.noId` | "If they can't show a photo ID, don't confirm. Tell your department coordinator instead. Nothing changes for {absent} until the coordinator decides." |
| `host.walkin.confirm` | "{walkIn} is here instead of {absent}" |
| `host.walkin.sent` | "Sent to your department coordinator. The hours move to {walkIn} only after they approve." |
| `host.walkin.refused` | "The app can't record {walkIn} for this shift. Nothing has changed for {absent}. Your department coordinator has been told." |
| `host.notRun.card` | "Check-in not run. Confirm who was here by {date time}." |
| `host.notRun.was` / `.wasnt` | "Was here" / "Wasn't here" |
| `host.notRun.note` | "Nobody is recorded as missing, because check-in didn't run. If you choose \"Wasn't here\", your department coordinator decides what is recorded." |
| `host.exams.shortNotice` | "Short notice: there may not be enough ISAs for this exam." |
| `host.exams.locked` / `.frozen` | "Locked. Ask your department coordinator to change it." / "This exam can't be changed once check-in opens." |
| `host.exams.cancelBody` | "Cancel {exam}? Assigned ISAs are told and their shifts are released. This is not a drop for them." |
| `host.prefs.quiet` | "Alerts about open spots wait until 7:00 AM, unless the exam is within 24 hours. Everyone gets them at the same time." |
| `errors.ALREADY_EXTENDED` | "Check-in has already been extended once." |
| `errors.UNDO_EXPIRED` | same as `host.mark.undoExpired` |
| `errors.WALKIN_NOT_ELIGIBLE` | same as `host.walkin.refused` |
| `errors.CHECKIN_NOT_OPEN` | "Check-in isn't open yet. It opens at {time}." |
| `errors.CHECKIN_CLOSED` | "Check-in has closed. You can still mark people present until {date time}." |
| `errors.RATE_LIMITED` (walk-in search) | "Too many searches for this exam. Tell your department coordinator who came instead." |
| `trial.banner`, `trial.editorNote`, `legal.a11y` | `docs/tasks/T2-017-trial-copy.md` §2 |

Each error sentence has a test that the raw code never shows. More links the accessibility statement with `legal.a11y`.

## Time display (P-56 (5), T-66, R-UX-052)

- Every time is shown in the organization's IANA zone with its abbreviation ("10:00 AM PST"); a second `DeviceTime` line ("8:00 your time") only when the device zone reads differently.
- Countdowns, window open and close, the +10 min state, code refresh and the undo window all use the server-corrected clock (`createClock`), never the raw device clock; the server decides every window.
- Daylight-saving days keep real lengths in minutes; an exam across midnight shows the end day.

## Accessibility (WCAG 2.1 AA)

- axe clean on every screen and state; 200% zoom and 320 px reflow; 44 px targets; reduced motion stops the countdown bar animation; reduced transparency uses opaque surfaces.
- Code screen: PIN read digit by digit ("4 8 2, 9 1 3"); the QR is `aria-hidden`; the countdown is **not** announced each second: a polite live region speaks only "New code" on rotation and "Code expired" once. The 60-s code is a security time limit. The untimed alternative is Mark present (PC-20). In any VPAT or accessibility statement, record SC 2.2.1 as "Supports with exceptions" and describe that alternative. **No screen, page or document claims WCAG conformance** until a human audit with a screen reader has been done (B-24) (L3-17 (a)).
- Status is text plus icon, never colour alone. Sheets: focus to the title, trapped, Escape closes, focus returns (T-57 (7)). After Mark present, focus moves to Undo and a polite live region says `host.mark.undo`; the undo time is announced once ("Undo available for 10 seconds"); the verifier checks this with a screen reader (L3-17 (b)). After undo or its expiry, focus goes back to the person's row.
- Keyboard: next and previous ISA on ← →; TV and D-pad focus visible (P-33).

## Small behaviours (each one gets a test; the verifier checks every one)

1. **Expiry and timeouts.** Code fetch at `validUntil − 3 s` by server time; swap at `validUntil`; "Code changing…" until `validUntil + 10 s`; then digits and QR are blanked (never a dead code) and "Code expired — Refresh" shows, retrying every 5 s while online (PC-06, PC-07). The undo bar lasts 10 s by server time; the server allows 10 s from `confirmedAt` plus 2 s for the network (T-69). Confirm-attendance closes at end + 24 h.
2. **Window opens by itself.** Home re-checks every 15 s and on `visibilitychange`; at start − 15 min the card pins itself and the pop-up shows once per exam per device (PC-03).
3. **Wake lock** while S3 is open, re-requested on `visibilitychange`, released on close; unsupported shows `host.code.wakeLock` (PC-08).
4. **Sleep or hidden tab:** stop fetching, blank the code; on return fetch at once with "Refreshing…" (PC-09). No fetch while hidden, so no extra audited views.
5. **Auto-close:** S3 moves to the next ISA when the current one checks in ("Checked in at…" for 3 s); after 2 min with no tap it closes to the card (PC-11, T-69).
6. **Empty:** no ISAs assigned; a code-only check-in after start shows `afterStart`, a Mark present after start does not; everyone checked in; no exams; no offerings ("You're not listed as the instructor of any class in {unit}. Contact your department coordinator.").
7. **Loading:** skeletons; buttons stay disabled with a sentence nearby (checklist 44).
8. **Offline:** banner; codes blank after the grace; Mark present, walk-in, extend and confirm are disabled with `host.code.offline`. No offline queue (MP-10).
9. **Errors:** every code has its sentence; `VERSION_CONFLICT` in the editor reloads the exam and keeps the professor's typed values for review; `EVENT_CHANGING` says "Your department is changing this exam. Try again in a moment."
10. **Double taps and retries:** every action button disables while saving; `+10 min` disables after the first tap and after success shows `extended` (works once; a second device gets `ALREADY_EXTENDED` and shows the same sentence); Mark present twice returns the first record; undo after undo is a no-op.
11. **Two devices or co-hosts:** both show the same code (PC-13); an extension on one shows on the other within 15 s; undo works only on the device of the host who marked (server checks the actor).
12. **Time zones and boundaries:** a device in another zone, a device clock 5 minutes off, the spring-forward and fall-back days, an exam across midnight, a window that closes at the exam's end when the exam is shorter than 20 min.
13. **Races with other users:** an ISA checks in while the host opens Mark present (the sheet shows "{name} just checked in" and closes); a Mark present at window close means S6 never shows (P-66 (1)); a unit admin changes the exam while the editor is open (`VERSION_CONFLICT`); a cancel while S3 is open closes it with `host.code.cancelled`; a walk-in whose eligibility fails is refused and the coordinator is told.
14. **What each role sees:** in a trial org every screen shows `trial.banner` and the editor `trial.editorNote`; a host never sees lateness for another exam, a walk-in refusal reason, or a not-enrolled confirmation; a host never sees their own code (`NOT_AUTHORIZED`, R-CHK-010), never another exam's ISAs, never hold state; an ISA-only account cannot open any `#/host/*` route (permission-denied state).
15. **Audited:** every code view (exists), every `hostView` (coalesced within 15 min) and `walkInSearch` (query length only), every Mark present, undo, extension, walk-in, not-run answer, exam create, change and cancel. Nothing sensitive in the client log (event name plus typed code only).
16. **Limits:** `attendance.code` 30 calls a minute per host per event (PC-14); walk-in search needs 2+ letters, returns 5, at most 10 per host per event; Mark present 1 to 40 people; no "Mark all" (MP-09, T-69).

## Tests

- **Unit (Vitest):** countdown and refresh timing with a fake server clock (skew ±5 min, DST days, midnight); the stale-code state machine; extend-once state; undo timer; the role switcher; permission table by exam state; every new error code has a sentence and never shows raw; strings come only from `strings.json` (checklist 41); no ID-number field exists in the walk-in sheet; nothing is written to web storage.
- **Mock server:** implements every new callable above with every error code, the 10-s undo by server time, extend once, and the disclosure entries (asserted).
- **e2e (Playwright):** check-in opens by itself; code rotates and recovers from a failed refresh; sleep and wake blanks and refetches; offline; Mark present then undo, and undo after 10 s refused; walk-in happy path (attest required), refusal with no reason, 11th search refused; check-in not run; post, change before lock, locked, frozen at check-in open; notification settings; every screen and state added to `e2e/screens.ts` so viewports, themes, 200% zoom, touch targets and one-line labels are covered (checklist 42, 51); axe on each.
- **Screenshots:** every screen and state at three sizes (bp-xs flip phone, phone, desktop) in light and dark, attached to the PR for CEO review.

## Choices made in this spec

All settled by T-69 (CTO defaults) and P-66 (CEO): tabs and role switcher; audited `hostView`; name search with 5 results; walk-in from check-in open to exam end; "Wasn't here" goes to the coordinator; `host_checkin_open` cannot be muted; auto-close after 2 min and no "Mark all"; posting in scope; 2 s undo grace. The CEO may still override the T-69 defaults.

## Legal required changes (folded, T-71)

From `docs/legal/reviews/2026-12-17-T3-002-003-spec-prereview.md`: L3-3 (M) Privacy, `hostView` only · L3-4 (M) Walk-ins ID check and attest · L3-5 (M) no refusal reason · L3-6 (M) search limits · L3-7 (M) absent-ISA notice · L3-8 (M) Lateness, amended by P-66 (2) · L3-9 (M) no-show wording · L3-15 (M) trial banner and editor note · L3-17 (M) accessibility · L3-18 (M) screenshots · L3-19, L3-21 (L) copy and trial basis labels · §4.1 copy. Also P-66 (1) Mark present counts as run (S6), P-66 (3) declined walk-in. Not for this spec: L3-1, L3-2, L3-10 to L3-14, L3-16, L3-20 (T3-003, T2-017).

## Done when

- `pnpm check` and CI pass, including a11y and viewports on every new screen and state.
- Each screen is tested against the mock server for every error code; every small behaviour above has a passing, tagged test (rule IDs assigned by the CTO in `docs/rules/rules.yaml` before the build, from R-UX-060 to R-UX-079).
- Opus verifier (check-in parts) and Sonnet verifier approve, recorded in `docs/verification/`.
- Legal pre-review and copy review recorded with no open High; every "Legal to approve" string replaced by the approved text word for word.
- Screenshots attached to the PR; visual polish re-checked once the CEO signs off the design canvas.
- `HANDOFF.md` and `docs/CHANGELOG.md` updated.

## Carried from the T2-016 build review (T-81)

- A host reads the whole check-in document, so the professor's screens must never show `lateContest` (the reason code or outcome of an ISA's request) or the no-show `contest` (Legal L3). Add a test that no host screen string or field reads them.
- Screen and error copy (`worker.notRun`, `worker.afterStart`, `worker.lateContest`, `host.walkin.*`, `errors.*`) uses Legal's section 6.1 word for word; Legal reviews it again with the screens (Legal L6).
