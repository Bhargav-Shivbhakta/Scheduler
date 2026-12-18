# Feature detail register

Dec 16, 2026 · Product team (Claude Opus) for the CEO

This register lists every small behaviour a person meets in each release-1 feature. The CEO's
bar: "if there is a QR code, it should expire after a set time and the professor is asked to
refresh it." Each row has a status:

- **decided**: settled in a decision (P-/T-) or a rule (R-); the ID is cited.
- **built**: exists in code; cited as `file:line`.
- **missing**: nobody has decided or built it yet. The row proposes a behaviour with numbers and
  names who decides: **CEO** (product choice), **CTO** (technical), **Legal** (copy or privacy).

If a row is both decided and built, it is marked `built` and the decision is cited beside it.

**Where code citations point**

- `t3:` means branch `phase3/t3-001-worker-screens` at `a7fc371` (PR #11), under `apps/web/src/`.
- `t10:` means branch `phase2/t2-010-notifications` (PR #9).
- `main:` means `main` at `5489945`, from the repo root.

**Sources:** `docs/product/plan-and-spec.md`, `docs/decisions/README.md` (plus T-51, T-53, T-57,
T-58 on the open branches), `docs/rules/rules.yaml`, `docs/architecture/system-design-pack.md`,
`docs/tasks/*.md`, and the T3-001 screens.

The product rules still live only in `plan-and-spec.md`. Any `missing` row that the CEO accepts
becomes a decision row and a rule ID first, and code comes after that. This file proposes; it
decides nothing.

---

## 1. Sign-in and the not-registered / wrong-account outcomes

| # | Behaviour | Status | Reference, or proposal for missing items | Decides |
| --- | --- | --- | --- | --- |
| SI-01 | University SSO only, one tenant per university | decided | P-44, R-SEC-001, T-03 | — |
| SI-02 | Person on an active roster lands on the dashboard (Open exams) | built | `t3:app/App.tsx:100-125`, `t3:app/hooks.ts:60` (default `/exams`) | — |
| SI-03 | University account not on any roster: "You're not on a department roster yet…", with a Sign out button | built | `t3:strings.json:25`, `t3:auth/SignInOutcome.tsx:36-40`; P-44 | — |
| SI-04 | Personal (non-university) account: "Use your official university account", with a Sign in again button | built | `t3:strings.json:30`, `t3:auth/SignInOutcome.tsx:41-43`; P-44 | — |
| SI-05 | Neither outcome screen reveals who is or is not on a roster | built | `t3:auth/SignInOutcome.tsx:12-16` (R-UX-043); P-44 | — |
| SI-06 | The server tells the screen which outcome applies | missing | `main:engines/identity/signin.ts:42,97-99` throws one `NOT_AUTHORIZED` for every refusal, but the screen expects `NOT_ON_ROSTER` / `WRONG_ACCOUNT` / `ORG_INACTIVE`. Proposal: the blocking function returns a fixed reason code. A wrong provider or domain maps to `WRONG_ACCOUNT`, no active membership to `NOT_ON_ROSTER`, an inactive org to `ORG_INACTIVE`. All three are logged as counts only, with no email | CTO + Legal (whether `ORG_INACTIVE` may be shown) |
| SI-07 | "Sign in again" after a wrong account picks a different account | missing | Today the retry may silently reuse the IdP's cached personal session. Proposal: sign out of the app, then restart SSO with `ForceAuthn=true` (SAML) or `prompt=login` (OIDC). Add the line "If it keeps choosing the wrong account, open a private window" | CTO; Legal for the copy |
| SI-08 | Org not switched on yet: "Your university has not switched Scheduler on yet…" | built | `t3:strings.json:26`; R-PRV-017 | — |
| SI-09 | SSO failure or cancel: "Sign-in did not finish. Try again." | built | `t3:strings.json:27`, `t3:auth/SignIn.tsx:27` | — |
| SI-10 | Double tap on Sign in: button disabled while SSO opens | built | `t3:auth/SignIn.tsx:46-48` | — |
| SI-11 | Inactivity limit 12 h, total limit 7 days, set per org | built | `t3:auth/session.ts:15-25`; T-16, R-SEC-007 | — |
| SI-12 | Client checks the session every 15 s and when the tab becomes visible; real use counts as activity | built | `t3:app/session-guard.ts:6,15-28` | — |
| SI-13 | Expired session on any call returns to sign-in with "Your session ended. Sign in again." | built | `t3:app/App.tsx:45-57`, `t3:strings.json:23` | — |
| SI-14 | Sign out in one tab ends the other tabs within 15 s | built | `t3:app/session-guard.ts:43-47` (other tabs show "Your session ended") | — |
| SI-15 | After sign-in, the person returns to the screen they came from (for example a notification link to `#/exams/<id>`) | missing | The SSO redirect can drop the hash. Proposal: save `returnTo` in `sessionStorage` before SSO, accept only internal `#/` paths, restore it once, then clear it | CTO |
| SI-16 | Person removed while signed in | decided | Tokens are revoked and the next call fails (R-ACC-012). Reads end within 1 h (R-ACC-013). The next sign-in shows SI-03 | — |
| SI-17 | Person just added to the roster tries again | missing | Proposal: add to SI-03 the line "If your coordinator added you in the last few minutes, sign in again." With no caching, a new membership counts at the next sign-in | Legal (copy) |
| SI-18 | Admin without MFA | missing | R-SEC-006 strips admin roles when MFA is absent, but no screen says so. Proposal: banner on the admin's home: "Admin tools need two-step sign-in. Sign out and sign in with your second step." Worker and host screens keep working | CEO + Legal (copy) |
| SI-19 | Person with several roles (for example host and worker) switches between them | missing | P-09 and R-ACC-009 say each role sees only its own screens, but no role switcher exists (T3-002/003). Proposal: a "Working as: Proctor / Professor / Coordinator" switch in More and in the sidebar, remembered per device, cleared at sign-out | CEO |
| SI-20 | Privacy notice under the Sign in button | built | `t3:strings.json:29` (draft); the production gate blocks draft copy (`t3:production-gate.ts:26-39`, R-SEC-060) | Legal approves final text |
| SI-21 | Sign-out on a shared or lab computer leaves nothing behind | missing | The filter is cleared (`t3:app/session-guard.ts:38`), but the push device stays registered (see NT-14) and the light/dark choice stays (harmless). Proposal: sign-out unregisters this device's push token first, then signs out | CTO |
| SI-22 | Outcome screens announced to screen readers | built | `t3:auth/SignInOutcome.tsx:33` (`role="alert"`) | — |
| SI-23 | Times shown in the org's time zone even on a device set to another zone | built | `t3:time.ts:1-13` (formatter uses org `tz`) | — |
| SI-24 | Label the time zone when the device zone differs from the org's | missing | Proposal: when the device zone differs from the org's, add "(Pacific time)" after every time. This helps temporary proctors from other campuses and travellers | CEO |

## 2. Department and class filters

| # | Behaviour | Status | Reference, or proposal for missing items | Decides |
| --- | --- | --- | --- | --- |
| FI-01 | Department chips: "All" plus the worker's own units only, never others | built | `t3:screens/ExamFilters.tsx:37-51`; P-43 | — |
| FI-02 | Class chips appear only inside a chosen department and carry the course colour | built | `t3:screens/ExamFilters.tsx:52-69`; P-41, P-43 | — |
| FI-03 | The colour is never the only cue: each chip has a text label and a dot | built | `t3:screens/ExamFilters.tsx:27-28`; R-A11Y-005 | — |
| FI-04 | Chips are toggle buttons with `aria-pressed` | built | `t3:screens/ExamFilters.tsx:20-26` | — |
| FI-05 | The last filter is remembered on the device: a department ID and a course code, nothing personal | built | `t3:screens/filter.ts:11-21,59-65`; P-43 | — |
| FI-06 | The remembered filter is cleared whenever a session ends | built | `t3:screens/filter.ts:23-30`, `t3:app/session-guard.ts:38` | — |
| FI-07 | A remembered filter that no longer matches (unit left, course has no open exams) falls back to All | built | `t3:screens/filter.ts:33-42` | — |
| FI-08 | Tell the person when the remembered filter was dropped | missing | Today it falls back silently. Proposal: a one-time info line, "CS 160 has no open exams now, so all exams are shown." | CEO |
| FI-09 | No match: "No open exams match this filter. Choose All…" | built | `t3:strings.json:338`, `t3:screens/OpenExams.tsx:75,86` | — |
| FI-10 | Class chip order | missing | Today chips are in first-seen order (`t3:screens/filter.ts:53-57`). Proposal: ascending course code (CS 108, CS 160, CS 210) | CEO |
| FI-11 | Department row when the worker has only one unit | missing | Today "All" and the one unit both show. Proposal: hide the department row when there is 1 unit and show the class chips at once | CEO |
| FI-12 | Many classes (more than 12) on narrow screens | missing | P-33 forbids horizontal scroll. Proposal: chips wrap. Past 12 classes, show a "Class" select instead of chips | CTO (Design) |
| FI-13 | Filter save when storage is blocked (some private-browsing modes) | missing | `t3:screens/filter.ts:62` `setItem` is not in try/catch, so the screen can crash. Proposal: wrap it, and keep the filter in memory for the visit | CTO |
| FI-14 | Two tabs | missing | Each tab keeps its own filter, and the last tap wins in storage. Proposal: accept this as is, with no sync | CTO |
| FI-15 | A notification deep link hides the filters and shows one exam | built | `t3:screens/OpenExams.tsx:71-79` | — |
| FI-16 | Option to hide exams I can't claim | missing | Ineligible exams show with their reason (`t3:screens/ExamCard.tsx:47-49`). Proposal: keep showing them, sorted after eligible ones, with no toggle in release 1 | CEO |

## 3. Open exams list

| # | Behaviour | Status | Reference, or proposal for missing items | Decides |
| --- | --- | --- | --- | --- |
| OE-01 | Only exams whose slots are open (locked, not started) are listed | decided | P-14, R-EXM-021, R-CLM-012 | — |
| OE-02 | Card: course and colour, title, date and time range in org time zone, building and room, spots left, map link | built | `t3:screens/ExamCard.tsx:33-52`, `t3:time.ts:44-51`, `t3:strings.json:40-54` | — |
| OE-03 | Spots left: "1 spot left", "{n} spots left", "No spots left" | built | `t3:strings.json:40-42`, `t3:copy.ts:17` | — |
| OE-04 | Ineligible exam: the button is disabled and the reason shows as a sentence | built | `t3:screens/ExamCard.tsx:22,47-49`, `t3:strings.json:288-299` | — |
| OE-05 | Loading state | built | `t3:screens/OpenExams.tsx:108-109` (text "Loading"). Proposal for later: card skeletons after 300 ms (CEO) | — |
| OE-06 | Empty state: "No open exams right now…" | built | `t3:strings.json:36` | — |
| OE-07 | Load error shows the error sentence | built | `t3:screens/OpenExams.tsx:112-116` | — |
| OE-08 | Load error has a Try again button | missing | Proposal: a "Try again" button under every load error, on every screen. It retries at most once per 2 s | CTO |
| OE-09 | The list stays current while open | missing | Today it loads once (`t3:screens/OpenExams.tsx:104`), so spots left goes stale and newly opened exams never appear. Proposal: reload on `visibilitychange` (when visible), every 30 s while visible, and with a "Refresh" button. Or a live listener on public slots, which unit members may read. Show "Updated 9:42 AM" | CTO |
| OE-10 | Offline: the claim button is still active | missing | The offline banner shows (`t3:app/Shell.tsx:41`), but Claim stays tappable. Proposal: while offline, disable Claim and show "Claims need a connection" on the card | CTO |
| OE-11 | Sort order | missing | Proposal: by start time, soonest first. Exams starting within 72 h that still need proctors come first, with the text label "Needs proctors" | CEO |
| OE-12 | "Short notice, staffing is not guaranteed." note on short-notice exams | missing | R-EXM-010 is decided, but there is no string and no card note. Proposal: a card note for host and worker on `shortNotice` events | CTO (build) |
| OE-13 | Exams not yet open ("Opens Tue 9:00 AM") | missing | Proposal: a collapsed "Opening soon" section that lists the next 14 days' exams with their open time, and no claim button. It helps ISAs plan and avoids a 7-day-early rush | CEO |
| OE-14 | Deep link to an exam that is full, started, cancelled, another org's or unknown: "That exam is not open any more." plus "See all open exams" (no detail leaks) | built | `t3:screens/ExamList.tsx:19-26`, `t3:strings.json:50-51` | — |
| OE-15 | Stale card where the exam has already started: claim gives "This exam has started…" | built | `t3:strings.json:265`; R-DRP-002 / EVENT_STARTED | — |
| OE-16 | Exam being changed: "A coordinator is changing this exam. Try again in a moment." | built | `t3:strings.json:266`; R-EXM-016 | — |
| OE-17 | First screen in under 2 s, every action confirms in under 1 s | decided | R-PERF-005, R-PERF-006 (specified, needs a test) | — |
| OE-18 | No other worker's name anywhere | decided | T3-001 spec §5, R-SEC-052 | — |
| OE-19 | DST: times are formatted with Intl in the org zone, so a 1:30 AM exam on Mar 14, 2027 shows correctly | built | `t3:time.ts:5-13` | — |

## 4. Claim (P-42 confirmation, first come first served, holds)

| # | Behaviour | Status | Reference, or proposal for missing items | Decides |
| --- | --- | --- | --- | --- |
| CL-01 | One tap: "Claim a spot". The server picks the slot (claimAny) | built | `t3:screens/claim-flow.ts:76-96`, `t3:api/client.ts:37-73`; T-36 (3) | — |
| CL-02 | Strict first come, first served; random slot order; no start delay | decided | P-08, T-36, T-39, R-CLM-013, R-CLM-036 | — |
| CL-03 | Fan-out fairness: all slots-open alerts are released at one time, with recipients shuffled | decided | T-58 (3), T-51 (10), R-NOT-026 | — |
| CL-04 | First claim for a course in a term asks "Confirm you're not enrolled in {course} this semester" | built | `t3:screens/EnrolmentSheet.tsx:8-23`, `t3:strings.json:326-331`; P-42 | — |
| CL-05 | Confirmation stored server-side (yes only, per person, course and term); a claim without it is refused | decided | P-42 (`NOT_ENROLLED_CONFIRMATION_REQUIRED`); server built in T2-012 | — |
| CL-06 | Confirmation remembered in the visit, so the question is not asked twice | built | `t3:screens/claim-flow.ts:74-75,97-103` | — |
| CL-07 | Confirmation given, but the claim loses (`SLOT_TAKEN`) | missing | Proposal: the server stores the confirmation in its own transaction before the claim, so it is never asked again that term | CTO |
| CL-08 | Enrolled per imported data: "You are enrolled in this course, so you can't proctor its exam." | built | `t3:strings.json:290`; R-CLM-005 | — |
| CL-09 | Double tap: a second claim while one runs is ignored | built | `t3:screens/claim-flow.ts:77` | — |
| CL-10 | Two tabs or two devices claim the same exam | built | The server is idempotent: "You already hold a spot in {title}" (`t3:strings.json:44`); R-CLM-019, T-37 (3), T-09 | — |
| CL-11 | `BUSY_RETRY`: up to 2 automatic retries, at least 1 s apart plus 0–250 ms jitter, with the message "Very high demand. Trying again in a moment." | built | `t3:api/client.ts:21-23,61-71`, `t3:strings.json:48` | — |
| CL-12 | Client limiter matches the server's 10 attempts per 10 s; `RATE_LIMITED` says how many seconds to wait | built | `t3:api/limiter.ts:2`, `t3:api/errors.ts:54-58`; T-35 (4), R-CLM-035 | — |
| CL-13 | Lost race: "Someone else claimed that spot first." with similar open exams, and the list reloads | built | `t3:screens/claim-flow.ts:63-66`, `t3:screens/ExamList.tsx:41-57`; R-CLM-017 | — |
| CL-14 | What counts as "similar" | missing | Proposal: same unit, eligible for the worker, starting within ±2 days of the lost exam, at most 3, soonest first | CEO |
| CL-15 | Success: "You claimed {title}, {when}." | built | `t3:strings.json:43`, `t3:screens/claim-flow.ts:115-126` | — |
| CL-16 | Success offers "Add to calendar" inline | missing | Proposal: the success notice carries an "Add to calendar" button that opens the P-46 sheet | CEO |
| CL-17 | Undo a claim within 10 s | missing | R-UX-010 says "where possible". Proposal: an "Undo" button for 10 s after a claim calls a new `slots.undoClaim`, which works only within 10 s of `claimedAt`, is never a drop or late drop, and re-offers the slot without an alert | CEO + CTO |
| CL-18 | Weekly cap of 3 per person across all departments, and daily cap of 1, as department settings | decided | P-08, R-CLM-006/007/008/010 | — |
| CL-19 | Week = org `workweekStartDay` (Monday) in the org zone; day = local `YYYY-MM-DD` | decided | T-20, R-HRS-039, R-CLM-026 | — |
| CL-20 | An exam that crosses midnight (for example 11 PM–1 AM): which day and which week it counts for | missing | Proposal: the day and the week of its start, for caps, ledger and summary alike. Add a test at a Sunday-to-Monday crossing | CTO |
| CL-21 | Time conflicts include the 15-minute buffers | decided | T-18, R-CLM-025 | — |
| CL-22 | Hosts cannot claim their own exam | decided | T-27, R-STF-007 | — |
| CL-23 | Busy time added over a held slot: saved with the warning "Drop that slot or keep it." | built | `t3:screens/busy-actions.ts:37-38`, `t3:strings.json:139`; R-CLM-023 | — |
| CL-24 | Survey hold button only while surveys are switched on and a survey is pending | built | `t3:screens/OpenExams.tsx:111,124`; P-30 | — |
| CL-25 | Hold rules: 2 min, only within 72 h of the exam, one at a time, 3 a day | decided | `main:engines/rules/hold.ts:7-9`; flow 6 | — |
| CL-26 | Hold shows "Spot held until {time}" | built | `t3:screens/hold.ts:16-25` | — |
| CL-27 | Hold expiry on screen | missing | Proposal: a countdown ("1:42 left") that updates every second visually and is announced only at 30 s left. At 0 the card returns to normal with "Your hold ended." Needed only once P-30 is on | CEO (when P-30 is on) |
| CL-28 | Claim audited with the slot, booking record, ledger, `slot.claimed` and the calendar refresh, all in one transaction | decided | flow 4, R-CLM-014, R-SEC-027 | — |
| CL-29 | Claim results announced to screen readers (errors right away, others politely) | built | `t3:app/Notice.tsx:6,17` | — |
| CL-30 | A booking record missing for the term: "Your account is not set up for this term yet…" | built | `t3:strings.json:284`; R-CLM-032 | — |
| CL-31 | Claim-bot abuse | decided | App Check, transactions, caps, per-person rate limit (threat model, R-SEC-016). The 300-worker load test is a go-live gate (T-39) | — |

## 5. Over-20 request

| # | Behaviour | Status | Reference, or proposal for missing items | Decides |
| --- | --- | --- | --- | --- |
| OC-01 | Org switch off by default; while off, claims over the soft limit get `HOUR_CAP_SOFT`, "To claim it, ask your supervisor to lower your grading hours…" | built | `t3:strings.json:272`; T2-008 L4, R-HRS-055 | — |
| OC-02 | Proctoring alone over 20 h is a hard block | built | `t3:strings.json:271`; R-HRS-034 | — |
| OC-03 | Step 1 shows the worker's own numbers in a sentence, with "You don't have to ask" | built | `t3:screens/overcap-text.ts:7-14`, `t3:strings.json:94`; R-HRS-024, R-UX-006 | — |
| OC-04 | Fixed reason list (4 codes) and a Yes/No question about another campus job, with no free text | built | `t3:screens/OverCapFlow.tsx:25-57`, `t3:strings.json:95-113`; T2-008 L5–L6 | — |
| OC-05 | Step 2: fixed, versioned confirmation text with the new grading maximum, plus a checkbox | built | `t3:screens/OverCapFlow.tsx:59-94`, `t3:strings.json:101-102` | — |
| OC-06 | Expiry: the earlier of 24 h after asking and 24 h before the exam, shown in org time | built | `t3:strings.json:112`; P-40, R-HRS-054 | — |
| OC-07 | Under 60 min to expiry, no request can be made (`OVER_CAP_TOO_LATE`) | built | `t3:strings.json:273`; P-40 | — |
| OC-08 | One pending request per week (`REQUEST_ALREADY_PENDING`) | built | `t3:strings.json:275`; R-HRS-057 | — |
| OC-09 | A request that can never be approved: no hold is placed, and the card says "You don't need to do anything" | built | `t3:strings.json:77,274`; T2-008 L7 | — |
| OC-10 | My slots shows "Waiting for your coordinator. Decision due by {time}…" | built | `t3:screens/slot-parts.tsx:63-66`, `t3:strings.json:76` | — |
| OC-11 | Withdraw ("Cancel request") | built | `t3:screens/MySlots.tsx:57-61`, `t3:screens/slot-actions.ts:82-86` | — |
| OC-12 | Withdraw asks once and ignores a double tap | missing | Today there is no confirm and the button is not disabled while busy. Proposal: a sheet saying "Cancel your request for {title}? The spot reopens for others." with the button disabled while busy | CTO |
| OC-13 | `NEEDS_WORKER_RECONFIRM`: where the worker sees the new numbers and confirms again | missing | Copy exists (`t3:strings.json:278`), but no screen does. Proposal: the My slots card shows "Your coordinator needs you to confirm new numbers", with buttons Confirm (reopens step 2 with the new numbers) and Cancel request. If the worker does nothing, the request expires as usual | CTO + Legal (copy) |
| OC-14 | Outcomes: approved, with the new grading maximum and "Do not grade more than…"; declined; expired; withdrawn | built | `t3:screens/slot-parts.tsx:85-96`, `t3:screens/outcomes.ts:7-8`, `t3:strings.json:115-123` | — |
| OC-15 | How long outcome notices stay | missing | Proposal: until the worker taps "Got it", or 7 days, whichever comes first. The dismissal is stored server-side, so it holds across devices | CEO |
| OC-16 | Admin move takes the worker over the limit: Keep and ask, or Release (never a drop); no answer by the deadline means release | built | `t3:screens/MoveChoice.tsx:40-73`, `t3:strings.json:118-122`; T2-008 L1, R-HRS-052 | — |
| OC-17 | The coordinator can never decide their own request | decided | T2-008 L2, R-HRS-053 | — |
| OC-18 | Coordinator reminder halfway to expiry; slot reopens with alerts on decline or expiry; never expires silently | decided | T2-008 §4, L10 | — |
| OC-19 | Move, cancellation or roster removal ends the request as `voided` | decided | R-HRS-058 | — |
| OC-20 | Hosts cannot tell a held slot from any other; notices carry no names or hours | decided | T-53 (2), R-PRV-031, T2-008 L8 | — |
| OC-21 | Coordinator decision screen | missing | Proposal (T3-003): pending list sorted by expiry, soonest first, with "Due in 3 h" as text. Each row: ISA display name, exam, week, projected total, reason label, other-job Yes/No. Approve needs the flow-10 checkbox. Decline uses fixed codes (`hours_too_high`, `timesheet_mismatch`, `other`). Each list, get and decide writes a disclosure record | CEO + Legal |
| OC-22 | Two coordinators decide the same request at once | decided | Optimistic version check (T2-008 §3). The second gets "That request has already been decided." (`t3:strings.json:277`) | — |
| OC-23 | Request flooding | missing | Already limited to 1 pending per week. Proposal: also at most 5 request attempts a day per worker (`RATE_LIMITED`) | CTO |

## 6. My slots, drop and late drop

| # | Behaviour | Status | Reference, or proposal for missing items | Decides |
| --- | --- | --- | --- | --- |
| MS-01 | States shown: assigned, checked in, held, requested, no check-in recorded, moved | built | `t3:api/types.ts:81`, `t3:screens/MySlots.tsx:19-23` | — |
| MS-02 | Empty state: "You have no claimed slots…" | built | `t3:strings.json:65` | — |
| MS-03 | Loading and error | built | `t3:screens/MySlots.tsx:129-135` | — |
| MS-04 | Sort order and past slots | missing | Proposal: upcoming slots first, by start time. Past slots move to a "Past" section for 21 days (the contest window), then go to My hours only | CEO |
| MS-05 | Drop asks once and says what happens ("The spot reopens right away and other eligible ISAs are alerted…") | built | `t3:screens/DropPanel.tsx:15-33`, `t3:strings.json:68-72`; R-UX-009 | — |
| MS-06 | Late drop (less than 24 h before start) warning in the sheet; no effect on claims while P-30 is off | built | `t3:strings.json:70`, `t3:screens/DropPanel.tsx:19-25`; T-55, R-DRP-005 | Legal (sentence "Your coordinator can see late drops") |
| MS-07 | Late warning stays right while the sheet is open across the 24-h mark | missing | It is computed once at render (`t3:screens/MySlots.tsx:146`). Proposal: recompute every 15 s while the sheet is open. The server's late flag always decides, and the result text says so (`t3:strings.json:74`) | CTO |
| MS-08 | Undo a drop | missing | R-UX-010 / R-DRP-012 say "where possible". Proposal: no undo, because the spot is re-offered and alerted at once and an undo would race other ISAs. The sheet adds "You can't undo this." | CEO |
| MS-09 | Double tap on Drop slot: disabled while saving | built | `t3:screens/DropPanel.tsx:26-28` | — |
| MS-10 | Drop in another tab already happened: "You no longer hold {title}." | built | `t3:strings.json:75`; R-DRP-011 | — |
| MS-11 | No drop on checked-in slots | built | `t3:screens/MySlots.tsx:49-56`; R-CLM-034 | — |
| MS-12 | Drop closes at exam start | decided | R-DRP-001/002 | — |
| MS-13 | Drop within 2 h of start | missing | Proposal: allowed (R-DRP-001), but the host also gets an urgent push "1 slot reopened for {exam} starting at {time}", with no name, and the 24-h re-offer alert is sent at once | CEO |
| MS-14 | Drop cancels that slot's queued reminders; the host gets "1 slot reopened" with no name | decided | R-DRP-009, T2-010 L1, T-55 | — |
| MS-15 | Offline drop: "The connection failed…" | built | `t3:strings.json:286` | — |
| MS-16 | Add to calendar on each claimed slot | built | `t3:screens/MySlots.tsx:32-43` | — |
| MS-17 | Punch note on each claimed slot | built | `t3:screens/MySlots.tsx:118` | — |

## 7. Exam change notices (P-44)

| # | Behaviour | Status | Reference, or proposal for missing items | Decides |
| --- | --- | --- | --- | --- |
| CN-01 | Who may change an exam: the professor before lock, unit admins after lock, nobody once check-in opens | decided | P-44, R-EXM-014, R-ACC-015, R-EXM-037 | — |
| CN-02 | Change notices go only to that exam's hosts and its assigned ISAs, including room-only changes | decided | P-44, T-51 (1), R-NOT-035 | — |
| CN-03 | Required notice that can't be muted; push and preview are content-free ("You have an update about your shifts") | decided | T-51 (6), T2-010 L1 | — |
| CN-04 | Slot updated in place; the card says "Changed", what changed (time, room, or both), the new details, and links to the notice | built | `t3:screens/slot-parts.tsx:9-41`, `t3:strings.json:84-90`; R-UX-050 | — |
| CN-05 | Spots the change frees are re-offered only after the change completes | decided | R-NOT-036, T-51 (14) | — |
| CN-06 | Change into a conflict releases the slot (never a drop), with a "shift released" notice | decided | T-27, R-DRP-013, R-EXM-036 | — |
| CN-07 | How long "Changed" stays on the card | missing | Proposal: until the worker opens the notice, or until the exam ends. "Seen" is stored server-side so all devices agree | CEO |
| CN-08 | Where "See the change notice" goes | missing | Today it is an external link (`t3:screens/slot-parts.tsx:30-38`) with no defined target. Proposal: an in-app route `#/notices/<id>` showing old and new time and room, and who changed it as a role ("your department") | CTO |
| CN-09 | Several changes to one exam | missing | Proposal: the card shows only the latest, with "Changed 2 times"; the notice lists each change with its time | CEO |
| CN-10 | Cancelled exam on My slots | missing | Proposal: the card stays for 7 days as "Cancelled by your department on {date}. This is not a drop." with no actions, then disappears | CEO |
| CN-11 | Pay notice for a shift cancelled late | missing | Open lawyer item (HANDOFF §5, T2-005 review). Proposal: no pay wording in release 1 until the lawyer answers | Legal |
| CN-12 | Change inside quiet hours | decided | Required notices are never held; only competitive alerts are held (T-51 (4)) | — |
| CN-13 | One-time calendar copies don't update | built | `t3:strings.json:227`; P-46 | — |
| CN-14 | Change notice also tells the ISA to update a hand-added calendar copy | missing | Proposal: the notice adds "If you added this exam to your calendar by hand, change it there too." | Legal (copy) |
| CN-15 | Claim or drop while a change is in progress gets `EVENT_CHANGING` | built | `t3:strings.json:266`; R-EXM-016 | — |
| CN-16 | Professor's own view of a change made by an admin | missing | Proposal (T3-002): the host's exam card shows the same "Changed" note, and emails follow R-NOT-006 | CTO |
| CN-17 | Change stuck in `changing` for more than 10 min alerts the unit admin and on-call | decided | R-EXM-017, R-EXM-038 | — |

## 8. Add to calendar and the feed

| # | Behaviour | Status | Reference, or proposal for missing items | Decides |
| --- | --- | --- | --- | --- |
| CA-01 | Per-slot sheet: Google, Apple (.ics), Outlook (Microsoft 365), Outlook.com, Download .ics | built | `t3:screens/AddToCalendar.tsx:41-65`; P-46 | — |
| CA-02 | The sheet says it is a one-time copy and that only the feed updates itself | built | `t3:strings.json:227`; P-46 | — |
| CA-03 | Event text: "Proctoring: {course} {exam}", the room, and the times only; no description, attendee or organizer | built | `t3:screens/calendar-links.ts:5-21,73-91`; P-46 | — |
| CA-04 | Event times: exam times, or the credited window (15 min before and after, P-06) | missing | Today it uses exam start and end, so an ISA who trusts the calendar arrives on time, not 15 min early. Proposal: the event runs from start − buffer to end + buffer, with the title "Proctoring (arrive by 9:45): CS 160 Midterm 2" | CEO |
| CA-05 | Reminder alarm in the .ics | missing | Proposal: one `VALARM` 60 min before. Google and Outlook links use their own defaults | CEO |
| CA-06 | The same slot re-added after a move makes a duplicate | missing | The UID hashes title, start and room (`t3:screens/calendar-links.ts:65-71`), so a moved exam gets a new UID and the old copy stays at the wrong time. Proposal: UID = slot ID plus the org domain, so re-adding replaces the old copy in Apple and Outlook | CTO |
| CA-07 | .ics opens from the iPhone Home Screen app | missing | Opening a blob URL in a standalone PWA is unreliable on iOS. Proposal: verify on a device; if it fails, serve the .ics from a short-lived signed endpoint (5 min) | CTO |
| CA-08 | Feed: create a private link, shown once, with Copy | built | `t3:screens/Calendar.tsx:19-31`, `t3:strings.json:216-226` | — |
| CA-09 | One-tap subscribe for Google, Apple (`webcal://`), Outlook and Outlook.com | built | `t3:screens/Calendar.tsx:49-79`, `t3:screens/calendar-links.ts:93-106`; P-46 | — |
| CA-10 | Warning that anyone with the link can see your shifts, and that the calendar provider fetches it | built | `t3:strings.json:216,239`; T2-010 L5 | — |
| CA-11 | "Make a new link" and "Turn off link" ask first | missing | Both act at once (`t3:screens/Calendar.tsx:32-44`), which silently breaks existing subscriptions. Proposal: one sheet each: "Your current link stops working. Calendars subscribed to it stop updating." | CEO |
| CA-12 | "Link copied" when copying failed | missing | A clipboard failure is swallowed and the success text still shows (`t3:screens/calendar-actions.ts:25-29`). Proposal: on failure, select the link text and say "Copy didn't work. Press and hold the link to copy it." | CTO |
| CA-13 | Feed refresh delay in calendar apps | missing | Subscribed calendars refresh on the provider's schedule, sometimes only every several hours, so "updates itself" can mislead for a late change. Proposal copy: "Calendar apps refresh on their own schedule, sometimes only a few times a day. Scheduler and its emails always show the latest." | Legal + CEO |
| CA-14 | Feed contents: own assigned and checked-in shifts only, no other names, `no-store`, token stored only as a hash, stopped on removal | decided | R-NOT-012/013, T2-010 L5, T-51 (9) | — |
| CA-15 | Feed range and pending items | missing | Proposal: from 30 days back to the term's end. Requested (pending over-20) and held slots are left out | CEO |
| CA-16 | Feed token kept out of request logs | decided | Go-live item; R-NOT-024 stays `designed` (T-51 (3)) | — |
| CA-17 | Feed rate limit | missing | Proposal: 120 fetches per hour per token, then 429. Abuse is counted for monitoring with no token in logs | CTO |
| CA-18 | Feed rotation and revocation audited | missing | Proposal: audit entries `calendar.rotated` and `calendar.revoked` with no token | CTO |

## 9. QR / PIN check-in (ISA side)

| # | Behaviour | Status | Reference, or proposal for missing items | Decides |
| --- | --- | --- | --- | --- |
| CI-01 | Personal code per ISA, shown only by the host in person; QR plus 6-digit PIN; rotates every 60 s; 10 s grace | decided | P-21, P-47, `main:engines/attendance/types.ts:30-32`, R-CHK-004/005/007 | — |
| CI-02 | Window: 15 min before start until 10 min after, one 10-minute extension | built (T2-016) | R-CHK-030, R-CHK-031; decision T-79 | — |
| CI-03 | The screen opens the window by itself | missing | The window is checked once at render (`t3:screens/CheckIn.tsx:121-126`), so an ISA who opens it at T−31 min sees "Check-in opens…" forever. Proposal: re-check every 15 s and on `visibilitychange`; show "Check-in opens at 9:30 AM (in 12 min)" | CTO |
| CI-04 | PIN field: digits only, at most 6, numeric keypad, no autofill | built | `t3:screens/CheckIn.tsx:28,51-60` | — |
| CI-05 | Short or empty PIN: "That code has {n} digits. Enter all 6." / "Enter your 6-digit code." | built | `t3:screens/checkin-model.ts:16-20` | — |
| CI-06 | Double tap on Check in | built | `t3:app/hooks.ts:36-57` (second tap ignored) | — |
| CI-07 | Wrong or expired code: "That code is wrong or has expired. Ask your professor to show your code again, or to mark you present." | built | `t3:strings.json:280` | — |
| CI-08 | Auto-submit at the 6th digit | missing | Proposal: submit at 6 digits, which saves about 1–2 s of the 60-s code life (R-CHK-016, under 10 s) | CEO |
| CI-09 | 5 attempts a minute; then "Too many tries… Try again in {n} seconds." | built | `t3:api/errors.ts:54-58`; R-CHK-008 | — |
| CI-10 | In-app scanner: camera only after a tap; stops at once if the person leaves; times out after 15 s to the PIN | built | `t3:screens/Scan.tsx:40-77`, `t3:screens/scan-camera.ts`, `t3:screens/scan-text.ts:6`; T-57 (2) | — |
| CI-11 | Only `checkin:v1:<eventId>:<code>` counts; another exam's code sends the person to the PIN | built | `t3:screens/scan-text.ts:8-26`; T-57 (2), R-UX-045 | — |
| CI-12 | Scanner works on iPhone | missing | The scanner needs `BarcodeDetector` (`t3:screens/Scan.tsx:12-13,45-49`), which Safari does not offer, so every iPhone falls back to "This browser can't scan codes". Proposal: a pinned JS/WASM QR decoder used when `BarcodeDetector` is missing; test on iOS 17 and 18 | CTO |
| CI-13 | The phone's own camera app scanning the QR | decided | The payload is not a URL, so nothing opens; a forwarded photo can't deep-link (P-21). Proposal for the host screen: the line "Scan with the Scheduler app" (see PC-10) | — |
| CI-14 | Camera denied, error, unsupported: fall back to the PIN with a reason sentence | built | `t3:screens/scan-text.ts:32-42`, `t3:strings.json:161-167` | — |
| CI-15 | After a fallback, focus lands in the PIN field | built | `t3:screens/CheckIn.tsx:43-48` | — |
| CI-16 | Success: "You are checked in for {title}, {when}." | built | `t3:screens/CheckIn.tsx:99`, `t3:strings.json:159` | — |
| CI-17 | Checked-in state after a reload | missing | Only `assigned` slots are listed (`t3:screens/checkin-model.ts:10`), so after a reload the exam disappears and the screen says "Check-in opens…". Proposal: list checked-in slots in the window as "Checked in at 9:42 AM ✓" (text plus icon) | CTO |
| CI-18 | Offline in a basement room | built | Banner (`t3:app/Shell.tsx:41`); intro says to ask for Mark present (`t3:strings.json:151`) | — |
| CI-19 | Check-in after the end, or with nothing claimed | decided | Refused outside the window; the host can mark present until end + 24 h (T-44, R-CHK-020) | — |
| CI-20 | No location, IP, device fingerprint or image; QR has no person ID | decided | R-CHK-022 | — |
| CI-21 | Lateness | decided | `firstCodeShownAt` is recorded so a host's delay never counts as lateness (T2-011 L6). Release 1 shows no lateness | — |
| CI-22 | Check-out at the end | missing | Proposal: none in release 1. The summary shows scheduled times only (T-52) | CEO |
| CI-23 | Walk-in substitute (an ISA covering for a friend who never claimed) | built (T2-016, R-CHK-037..039; decision T-79) | No path exists: only assignees can check in (R-CHK-012). Proposal: the host taps "Someone else is here", which tells the coordinator by notice with no name. The coordinator uses a later admin-assign (T-35 (5)); no check-in is recorded meanwhile | CEO |

## 10. The professor's code screen (T3-002, not built)

The engine parts are on main (`main:engines/attendance`). The screen does not exist yet. Every row below is a proposal unless marked otherwise.

| # | Behaviour | Status | Reference, or proposal for missing items | Decides |
| --- | --- | --- | --- | --- |
| PC-01 | Hosts only; never their own code; from start − 15 min to 10 min after the start; only for assignees not yet checked in | decided | T-44 (1), R-CHK-003/010, `main:engines/attendance/README.md` (`currentCode`) | — |
| PC-02 | Each code view is audited; the first view records `firstCodeShownAt` | decided | T2-011 §1, L6 | — |
| PC-03 | Before the window: the exam card shows "Check-in opens at 9:30 AM (in 12 min)" and switches on by itself at 9:30 | missing | Re-check every 15 s and on `visibilitychange` | CTO |
| PC-04 | Assignee list: display names, room, and status for each ("Not checked in", "Checked in 9:42", "Marked present") | missing | Status as text and icon, never colour alone; sorted not-yet-in first, then by name | CEO |
| PC-05 | Tap a name to open a full-screen code view on a solid surface: QR at least 60% of the shortest side, dark on light even in dark mode, quiet zone 4 modules, error correction M; 6-digit PIN beside it as "482 913" at least 48 px, monospaced | missing | R-UX-017 (no glass behind the code). The screen reader reads the digits one by one; the QR is hidden from assistive tech | CTO (Design) |
| PC-06 | **Rotation:** the code refreshes itself before it expires | missing | The server returns `validUntil` plus `serverNow`. The client keeps the clock offset, fetches the next code at `validUntil − 3 s`, and swaps it at `validUntil`. A visible "New code in 42 s" bar; the countdown is never announced each second | CTO |
| PC-07 | **Stale code:** a refresh fails | missing | From `validUntil` to `validUntil + 10 s` (grace), keep the old code with "Code changing…". After the grace, hide the digits and QR (never show a dead code) and show "Code expired — Refresh". Refresh is a big button; retry automatically every 5 s while online | CTO |
| PC-08 | **Wake lock:** keep the screen on while a code is shown | missing | Screen Wake Lock API, requested when the code view opens and released when it closes. Re-request on `visibilitychange` (the OS drops it when hidden). Where it isn't supported: "Keep your screen on while ISAs check in." | CTO |
| PC-09 | **Phone sleeps or tab hidden:** stop fetching and blank the code while hidden; when visible again, fetch at once and show "Refreshing…" (no fetch while hidden, so no extra audited views) | missing | Avoids a stale code at wake-up, and audit noise | CTO |
| PC-10 | Hint under the QR: "Scan with the Scheduler app: Check-in → Scan code." | missing | Native camera apps can't use the code (CI-13) | Legal (copy) |
| PC-11 | **Auto-close:** the code view closes when that ISA checks in, showing "Checked in at 9:42 ✓" for 3 s; after 2 min with no tap it closes to the list | missing | Poll the ISA's status every 5 s while open, or listen on `checkins` (hosts may read it, R-CHK-018). This limits how long a code sits on an unattended screen | CEO |
| PC-12 | **Offline:** "You're offline. Codes can't refresh. Mark present needs a connection too; you can do it until {end + 24 h}." | missing | The code hides after the grace (PC-07) | CTO + Legal (copy) |
| PC-13 | Two devices or co-hosts show the same ISA's code | decided | The HMAC is deterministic per window, so both show the same code; each view is audited. Proposal: no lock between devices | — |
| PC-14 | Code-view rate limit | missing | Proposal: at most 30 `attendance.code` calls a minute per host per event (the normal rotation needs 1 a minute per open view); then `RATE_LIMITED`, "Wait {n} s" | CTO |
| PC-15 | Exam changed or cancelled while the screen is open | decided | Changes are refused once check-in opens (R-EXM-037). Proposal: a cancelled event closes the code view with "This exam was cancelled." | — |
| PC-16 | After the end: "Check-in closed. You can still mark people present until {end + 24 h}." | missing | Matches T-44 and `hostConfirm` | Legal (copy) |
| PC-17 | Key rotation during an exam | decided | The old key is accepted for 70 s after a rotation; a future `rotatedAt` more than 2 min ahead is refused (T-44 (7), `main:engines/attendance/README.md`) | — |
| PC-18 | Multi-room exam: which ISA goes to which room | missing | Slots don't say which room an ISA is in, and claimAny picks a slot at random. Proposal: each slot carries a room (one room per slot, at least one per room); the ISA's card and the host list show "Room GMCS 333"; ISAs can't choose | CEO |
| PC-19 | Brightness | missing | The web can't set it. Proposal: the hint "Turn your brightness up if the scan is slow" after 20 s with no check-in | CEO |
| PC-20 | Accessibility exception for the 60-s rotation | missing | WCAG 2.2.1 timing: rotation is essential for security, and Mark present is the no-timer path (`t3:strings.json:151`). Record this in the VPAT | Legal |

## 11. Mark present

| # | Behaviour | Status | Reference, or proposal for missing items | Decides |
| --- | --- | --- | --- | --- |
| MP-01 | Host marks present with a fixed reason (`device_problem`, `code_not_working`, `no_device`, `other`); none about health or accommodation | decided | `main:engines/attendance/types.ts:5`, T2-011 L3 | — |
| MP-02 | Window from check-in open to 24 h after the end; only on `locked` or `completed` events | decided | T-44 (4), R-CHK-020 | — |
| MP-03 | 1 to 40 people per call; never yourself | decided | `main:engines/attendance/types.ts:43`, T-44 (1) | — |
| MP-04 | Refused after an admin's decision (`CORRECTION_DECIDED`); an open contest closes as `moot` | decided | T-48 (1), T-44 (3) | — |
| MP-05 | The worker is told when a host marks them present | decided | T2-011 README, T-58 (4) | — |
| MP-06 | Confirmation sheet: "Mark {name} present? This records that {name} was here for {exam}." with a reason picker; button disabled while saving | missing | Screen T3-002 | CEO + Legal (copy) |
| MP-07 | Undo a mistaken Mark present | built (T2-016, R-CHK-036; decision T-79) | The engine has no unmark. Proposal: an "Undo" for 10 s that calls a new `attendance.unconfirm`, allowed only within 10 s and only by the same host, and audited. After that, only an admin correction | CEO + CTO |
| MP-08 | Marking an absent friend present (abuse) | decided | Audited with `confirmedBy`; coordinators see host patterns (`readEventCheckins`, T2-011 README). No automatic action | — |
| MP-09 | Mark present for everyone at once | missing | Proposal: no "Mark all" button. Each person is tapped, which keeps it a per-person statement | CEO |
| MP-10 | Offline | missing | Proposal: needs a connection; there is no offline queue. The 24-h window gives time | CTO |

## 12. No-show and contest

| # | Behaviour | Status | Reference, or proposal for missing items | Decides |
| --- | --- | --- | --- | --- |
| NS-01 | When the window closes (if check-in ran), any assignee with no check-in becomes "No check-in recorded" (never "no-show" on screen) | decided | T-42, `main:engines/attendance/types.ts:36`, R-CHK-019 | — |
| NS-02 | Worker notice with the host-confirm deadline (end + 24 h) and the contest deadline (21 days) | built | `t3:strings.json:79-80`, `t3:screens/slot-parts.tsx:48-58`; T-44 (5) | — |
| NS-03 | Contest once within 21 days, with fixed reasons and no free text | built | `t3:screens/ContestSheet.tsx:13-42`, `t3:strings.json:313-325`; R-UX-049 | — |
| NS-04 | Decided by an admin who is neither the worker nor a host; fallback to org admin; decide-by 14 days; reminders at 3 days and 1 day; escalation and an overdue notice | decided | T-44 (2), T-48 (3), T-58 (4) | — |
| NS-05 | Card after a contest is sent | missing | Proposal: "Correction requested. Decision due by {date}." with no button; then the outcome in Legal's exact sentences ("upheld" is never shown, T-58 (4)) | CTO + Legal |
| NS-06 | No-shows never affect eligibility, claim order, removal, hiring or score | decided | R-CHK-019, T-55 | — |
| NS-07 | A no-show's minutes in the 20-h ledger and in the coordinator summary | built (T2-016, P-52, R-HRS-070..072, R-CHK-044; decision T-79) | Not decided anywhere. Proposal: the ledger keeps the scheduled minutes, so a no-show can't free hours for a new claim the same week. The summary row shows the scheduled minutes with "No check-in recorded" and no total change, so the coordinator reads it next to the timesheet | CEO + Legal |
| NS-08 | Contest constants as org settings | missing | Today 21 d, 14 d, 24 h and 15 min are constants (attendance README "Known gaps"). Proposal: keep them fixed for the pilot | CTO |
| NS-09 | Deadlines shown in the org zone across DST | built | `t3:time.ts:34-37` | — |
| NS-10 | Exam ends early, or late | missing | Proposal: no change to minutes in release 1; credit stays as scheduled (P-06) | CEO |

## 13. Hours and the punch note

| # | Behaviour | Status | Reference, or proposal for missing items | Decides |
| --- | --- | --- | --- | --- |
| HR-01 | "This week's credit, not a timesheet": grading allocated, proctoring claimed, total, and what's left before the limit | built | `t3:screens/Hours.tsx:11-46`, `t3:strings.json:170-184` | — |
| HR-02 | Over-limit sentence with the numbers | built | `t3:screens/hours-model.ts:11-17`; R-HRS-002, R-UX-006 | — |
| HR-03 | Multi-unit total with a per-unit breakdown that only the worker sees | built | `t3:screens/Hours.tsx:48-69`; P-43, R-HRS-044 | — |
| HR-04 | Other weeks (next week especially) | missing | Only the current week is shown, but slots open 7 days ahead, so most claims land next week. Proposal: a week switcher with last week, this week and the next 2 weeks; ← → buttons with the label "Week of Dec 21" | CEO |
| HR-05 | Pending over-20 minutes | missing | Proposal: a line "Waiting for approval: 2 hours (not counted yet)" | CEO |
| HR-06 | Week boundary: Monday 00:00 in the org zone | decided | T-20, R-HRS-039 | — |
| HR-07 | Screen open over midnight Sunday to Monday | missing | Proposal: reload on `visibilitychange`; the label always comes from the server's `weekStart` | CTO |
| HR-08 | Hours reads audited (FERPA) | decided | R-HRS-044, R-SEC-051 | — |
| HR-09 | Punch note: "Proctoring: CS 160 Midterm 2, Thu Dec 18 (scheduled 10:00–11:50)" in the org zone; overnight shows the end day | built | `t3:screens/punch.ts:11-18`, `t3:time.ts:115-121`; T-52, R13-1 | — |
| HR-10 | "Punch the times you actually worked… HR timesheet is the official record" beside every Copy | built | `t3:screens/PunchNote.tsx:31-43`, `t3:strings.json:343`; R13-1 | — |
| HR-11 | Punch note times: exam or credited window | missing | The credit includes 15 + 15 min of buffers rounded up to the half hour (P-06), but the note shows exam times only. Proposal: "scheduled 9:45–12:00 (exam 10:00–11:50)". Must match CA-04 | CEO + Legal |
| HR-12 | "Copied" shown when copying failed | missing | `t3:screens/PunchNote.tsx:12-17` swallows the failure. Proposal: same as CA-12 | CTO |
| HR-13 | Punch notes for the week across DST | missing | `t3:screens/PunchNotes.tsx:7,14-17` uses a fixed 7 × 24 h. In the Mar 14, 2027 week (167 h) a Monday 00:30 next-week slot is included. Proposal: use the server's week bounds | CTO |
| HR-14 | Monday hours email to the ISA (with hours in the body) | missing | R-HRS-013 is designed; the T2-010 content rules allow no content in push and subjects, and say nothing on email bodies. Proposal: the body has the ISA's own week; the subject is content-free | Legal |
| HR-15 | Month-end reminder "Report your {month} hours in your HR timesheet by {deadline}." | decided | P-51 (optional per org; Legal wording pending) | Legal (wording) |

## 14. Weekly coordinator summary and CSV (T2-013)

| # | Behaviour | Status | Reference, or proposal for missing items | Decides |
| --- | --- | --- | --- | --- |
| WS-01 | Monday–Sunday parts split at month end; the 20-h week is never split | decided | P-50, P-51, R-RPT-001/002 | — |
| WS-02 | Ready notice at period close + 24 h and no later than the deadline day; content-free | decided | T-52 (R13-6, R13-10), P-51 | — |
| WS-03 | Unit admin of that unit only; every read and export audited and fails closed; org admins see unit totals | decided | T-52 (R13-3, R13-4), T-60 | — |
| WS-04 | Rows: class, exam, date, scheduled times, check-in time and method, confirmer as a role, status label, minutes | decided | T2-013 §2 | — |
| WS-05 | "No check-in recorded"; "in {unit} only"; "not the official record" on screen and in CSV row 1 | decided | R13-2, R13-7, R13-8 | — |
| WS-06 | "Can still change until…" and "Updated…" | decided | R13-6 | — |
| WS-07 | CSV: signed URL of at most 15 min, deleted after 24 h; `= + - @`, tab and CR neutralised; handling confirmation before download; never emailed | decided | T2-013 §3, R13-5 | — |
| WS-08 | Empty period | missing | Proposal: "No proctoring in {unit} from {start} to {end}." with no CSV button | CEO |
| WS-09 | Order, paging and search | missing | Proposal: by ISA display name A–Z; 50 ISAs a page; a name search filters on the client only within the loaded page | CEO |
| WS-10 | Download link expired before tapping | missing | Proposal: "This download link expired. Create a new one." with one tap to regenerate (audited again) | CTO |
| WS-11 | CSV encoding and time zone | missing | Proposal: UTF-8 with a BOM (opens cleanly in Excel); times in the org zone with a column header "Times in America/Los_Angeles" | CTO |
| WS-12 | Export rate limit | missing | Proposal: 20 CSV exports an hour per coordinator, then `RATE_LIMITED` | CTO |
| WS-13 | Coordinator of two units | missing | Proposal: a unit picker; never a combined view (R13-8) | CEO |
| WS-14 | ISA's own view with a contest link | decided | R13-2 (through T2-012) | — |
| WS-15 | Deadline day on a weekend or holiday | missing | Proposal: no shift; the platform follows HR's date. HR to confirm | CEO (asks HR) |
| WS-16 | Members whose access ended still appear for the periods they worked | decided | R13-9 | — |

## 15. Roster, schedule and faculty import (T2-009)

| # | Behaviour | Status | Reference, or proposal for missing items | Decides |
| --- | --- | --- | --- | --- |
| IM-01 | Three uploads plus one review screen; nothing goes live until commit | decided | R-UX-003, R-IMP-002 | — |
| IM-02 | 5 MB, 20 000 rows and 50 MB unzipped; values only; every cell read as text; "ARR" means no fixed time; the real header row is found | decided | T2-009 §1, L8, R-IMP-004/005/014 | — |
| IM-03 | Banned column or value (RedID, GPA, DOB, grades, visa terms, values like "F-1"): the whole file is rejected and deleted | decided | T-41, T2-009 L3 | — |
| IM-04 | Faculty IDs matched in memory or as an HMAC; never shown in issues | decided | T2-009 L4, R-PRV-003 | — |
| IM-05 | Removal list: the admin types the count; a second confirm when more than 10% or more than 20 people go | decided | T2-009 L1 | — |
| IM-06 | Removed people get a required notice with no reason; a reinstate action; never a drop | decided | T2-009 L2, T-58 (1-2) | — |
| IM-07 | Raw files deleted after commit; abandoned imports after 7 days unless on hold; a destruction record | decided | T2-009 L5 | — |
| IM-08 | Blocked until the data agreement is recorded; allow-listed email domains only | decided | T2-009 L8, R-PRV-017 | — |
| IM-09 | Default grading minutes required for each unit; terms must not overlap | decided | T-29 (2), T-36 (4) | — |
| IM-10 | Commit progress and closing the tab | missing | Proposal: "Saving 412 of 1,280 rows". The commit runs on the server, so closing the tab doesn't stop it; reopening shows its status | CTO |
| IM-11 | Two admins import the same kind at once | missing | Proposal: one open import per unit and kind. The second sees "Another import of this kind is in progress (started 10:02 AM)" with no name | CTO |
| IM-12 | A re-import mid-term changes an ISA's class times and clashes with a slot they hold | missing | Proposal: keep the slot, tell the ISA "Your class schedule changed and now overlaps {exam}. Drop it or keep it.", and list the clash on the review screen | CEO |
| IM-13 | Multi-sheet XLSX; CSV encoding | missing | Proposal: choose a sheet when there are several; detect UTF-8 or Windows-1252 and show the detected encoding | CTO |
| IM-14 | Remember the column mapping per org and kind | missing | Proposal: pre-fill the last confirmed mapping (R-UX-005) | CEO |
| IM-15 | Issue volume | missing | Proposal: group by issue code with counts; show the first 200 rows per code, each with a one-click fix (R-IMP-002) | CTO |
| IM-16 | Instructor changed on re-import | decided | `hostIds` change spreads through a domain event (flow 8 step 4) | — |
| IM-17 | Audit entries with counts and affected person IDs; a changed grading default sends a notice | decided | T2-009 L6 | — |
| IM-18 | Term end date must cover finals | missing | Proposal: the import refuses a term whose end date falls before its last posted exam (also limits P-49 access ends) | CEO |

## 16. Temporary proctors and access windows (P-49, T2-014 not specified)

| # | Behaviour | Status | Reference, or proposal for missing items | Decides |
| --- | --- | --- | --- | --- |
| TP-01 | Every worker membership has an access end date; roster import sets the term end | decided | P-49 (1) | — |
| TP-02 | Coordinator or unit admin adds by official email with a start date and a required end date (at most 12 months, can be extended); professors can't add | decided | P-49 (2) | — |
| TP-03 | Same rules as any ISA (cross-department limits, not-enrolled check, check-in, surveys) | decided | P-49 (3) | — |
| TP-04 | 7 days before the end, the worker and coordinator are told | decided | P-49 (4) | — |
| TP-05 | End date set less than 7 days ahead | built in T2-014 (T-77): sent at once | Proposal: send the notice at once | CTO |
| TP-06 | What "end date" means | built in T2-014 (T-77): 23:59 org time, DST-safe | Proposal: access ends at 23:59 org time on that date (DST-safe, computed in the org zone) | CEO |
| TP-07 | Slot that starts before the end but ends after it | built in T2-014 (T-77) as R-CLM-040; CEO still to confirm | P-49 refuses only slots that start after. Proposal: a slot must end by the access end | CEO |
| TP-08 | At the end: membership closes, later slots are released and re-offered, the worker and professor are told, the "not registered" screen shows, devices and feed are revoked | decided | P-49 (4), T-58 (2) | — |
| TP-09 | Start date in the future | built in T2-014 (T-77) | Proposal: until the start, sign-in shows the same not-registered screen (no reveal, P-44); the welcome email on the start date says access is open | CEO + Legal |
| TP-10 | Re-opening after expiry | built in T2-014 (T-77), within the term ceiling (P-68) | Proposal: re-open restores access only; released slots stay released | CEO |
| TP-11 | Add form | built in T2-014 (T-77) | Proposal: email (allow-listed domains only, no duplicates), start date, end date and a confirmation sheet that repeats the dates. At most 50 adds a day per coordinator. Audited | CTO |
| TP-12 | Nothing deleted at expiry; records stay read-only under retention | decided | P-49 (5) | — |
| TP-13 | SDSU account only for now | decided | P-49 (6) | — |

## 17. Notifications, quiet hours and devices

| # | Behaviour | Status | Reference, or proposal for missing items | Decides |
| --- | --- | --- | --- | --- |
| NT-01 | Email always, push when allowed; no SMS, no inbox | decided | P-03, R-NOT-001, T2-010 L7 | — |
| NT-02 | Personal push and previews are content-free | decided | T2-010 L1, T-51 (6) | — |
| NT-03 | Required notices can't be switched off; switched off means neither email nor push | built | `t3:screens/Prefs.tsx:42-58`, `t3:strings.json:187-204`; T2-010 L4 | — |
| NT-04 | Optional: new exams open, a spot reopens, reminders, Monday summary | built | `t3:api/types.ts:120-121` | — |
| NT-05 | Toggle saves at once with "Saved."; disabled while saving | built | `t3:screens/Prefs.tsx:60-73,92-97` | — |
| NT-06 | Org quiet hours: default 22:00–07:00; competitive alerts (push and email) wait unless the exam is within 24 h; other email is never held | built | `t10:engines/notifications/types.ts:67`; T-51 (4), R-NOT-022 | — |
| NT-07 | Quiet hours explained on the settings screen | missing | Proposal: "Alerts about open spots wait until 7:00 AM, unless the exam is within 24 hours. Everyone gets them at the same time." | Legal (copy) |
| NT-08 | Personal quiet hours for non-competitive push | missing | The engine supports them (`t10:engines/notifications/delivery.ts:39`), but there is no screen. Proposal: one optional setting "Quiet push from __ to __"; reminders and required notices still email | CEO |
| NT-09 | 2-h exam reminder for an 8:00 AM exam (6:00 AM) | missing | Proposal: reminders are never held by quiet hours | CEO |
| NT-10 | Push permission asked only after a tap; iPhone needs Home Screen first; denied or unsupported explained | built | `t3:screens/push.ts:10-19`, `t3:strings.json:207-212` | — |
| NT-11 | Device re-registers on every start | built | `t3:app/device.ts:28-33`; L10-9 | — |
| NT-12 | At most 5 devices, oldest replaced; device records expire after 60 days | built | `t10:engines/notifications/types.ts:9`, `t10:engines/notifications/devices.ts:17` | — |
| NT-13 | See and remove my devices | missing | Proposal: More → Notifications lists "This device" and "4 other devices (last used Dec 12)", with "Turn off on this device" | CEO |
| NT-14 | Unregister at sign-out | missing | T-58 (9) assigns it to T3-001 round 3, but only `devices.register` exists (`t3:api/client.ts:92`). Proposal: `devices.unregister(token)` before sign-out | CTO |
| NT-15 | Recipient still an active member at send time | decided | T2-010 L2 | — |
| NT-16 | Every message links to its one action | built | `t3:app/routes.tsx:11-15` (`#/exams/<id>`); R-NOT-002 | — |
| NT-17 | An email link on iPhone opens Safari, not the Home Screen app | missing | Separate storage, so the person signs in again in Safari. Proposal: accept it; SSO keeps it to about 1 tap; SI-15 keeps the target | CTO |
| NT-18 | One-click unsubscribe for optional kinds | missing | Proposal: a `List-Unsubscribe` header (one-click) on optional kinds only, leading to Preferences; none on required notices | Legal + CTO |
| NT-19 | Email bounce | missing | Proposal: after a hard bounce, the app shows "We couldn't deliver email to you. Contact your coordinator." and the coordinator gets a content-free notice | CTO + Legal |
| NT-20 | Failed message alerting, including required kinds | decided | R-NOT-018; T-58 go-live item (L10-14) | — |

## 18. Data retention and legal holds

| # | Behaviour | Status | Reference, or proposal for missing items | Decides |
| --- | --- | --- | --- | --- |
| RT-01 | Retention schedule per org and category; no default in code | decided | T-23, R-PRV-010 | — |
| RT-02 | Daily retention job; nothing deleted early except at the org's request | decided | R-PRV-009, R-PRV-018 | — |
| RT-03 | Legal holds by category or subject; audit kept as long as the longest record it describes | decided | T-23, T-25 (5), R-PRV-026 | — |
| RT-04 | Raw import files: deleted at commit or after 7 days. CSV: 24 h. Outbox: 30 days. Devices: 60 days. Summaries never stored | decided | T2-009 L5, T2-013 §3, T-51 (9), `t10:engines/notifications/devices.ts:17`, R13-9 | — |
| RT-05 | Who places a legal hold, and how | missing | The `orgs/{org}/legalHolds/{id}` path is an assumption (T-58 (6)). Proposal: only the platform owner, on the university's written request, through a support tool; each hold has an ID, scope and reason code; audited. No in-app UI in release 1 | CEO + Legal |
| RT-06 | Org can't go active without retention values | missing | Proposal: activation is refused until every category has a value (R-PRV-017 gate) | CTO + Legal |
| RT-07 | Backups keep deleted data | missing | Proposal: 35-day backup retention, stated in the privacy notice (R-SEC-037) | Legal + CTO |
| RT-08 | Request logs with IP kept 30 days | missing | Stated in the draft notice (`t3:strings.json:29`), but no config enforces it. Proposal: set Cloud Logging retention to 30 days for those buckets | CTO |
| RT-09 | ISA's own records export (FERPA inspection) | decided | `reports.myRecords`, R-RPT-020 (T2-013 L-9) | — |
| RT-10 | Org export and delete with platform confirmation; a destruction record for each purge | decided | R-PRV-008, T-25 (6) | — |

## 19. App-wide behaviours

| # | Behaviour | Status | Reference, or proposal for missing items | Decides |
| --- | --- | --- | --- | --- |
| AP-01 | Offline banner on every screen; offline page for navigation (network-first with 4 s timeout) | built | `t3:app/Shell.tsx:41`, `t3:sw.ts:15-25` | — |
| AP-02 | New app version mid-session | missing | `t3:sw.ts:9` activates new versions at once. Proposal: show "A new version is ready. Reload" and never reload during a sheet or check-in | CTO |
| AP-03 | Light and dark, remembered on the device | built | `t3:app/App.tsx:27-43` | — |
| AP-04 | Sheets: focus to the title, Tab trapped, Escape closes, focus returns | built | `t3:app/Sheet.tsx:42-82`; R-UX-046/047 | — |
| AP-05 | Logger records only event names and codes | built | `t3:log.ts:1-10`; R-PRV-014 | — |
| AP-06 | Busy weekly pattern weekday numbering | missing | The screen sends Sunday as 0 (`t3:screens/busy-model.ts:20-23`, mock accepts 0–6 at `t3:api/mock/other.ts:26`), but Rules expects ISO 1–7 (`main:engines/rules/types.ts:49`). Sunday blocks would be refused. Proposal: send ISO 1–7 and fix the mock | CTO |
| AP-07 | Busy time across midnight (night job 22:00–02:00) | missing | Refused today (`t3:screens/busy-model.ts:18-19`). Proposal: allow end ≤ start to mean the next day, stored as two blocks | CEO |
| AP-08 | Busy removal can be undone for 10 s | built | `t3:screens/busy-actions.ts:9,41-54`; R-UX-010 | — |

---

## Top 25 missing details (ranked by risk to the pilot)

★ marks the items that need the CEO.

1. **PC-06–PC-09: the professor's code screen does not exist.** It needs auto-rotation at `validUntil − 3 s` using server time, a "Code expired — Refresh" state after the 10-s grace, a wake lock, and hiding the code when the phone sleeps. Without it, check-in can't run. (CTO)
2. **CI-12: QR scanning fails on every iPhone.** Safari has no `BarcodeDetector`, so it needs a bundled decoder. (CTO)
3. **SI-06: the server returns one `NOT_AUTHORIZED` for every refusal.** So the not-registered, wrong-account and not-switched-on screens can never appear. (CTO + Legal)
4. **SI-07: "Sign in again" after using a wrong account can loop** on the cached IdP session. It needs ForceAuthn or prompt=login. (CTO)
5. ★ **NS-07: a no-show's minutes.** Does a no-show keep its scheduled minutes in the 20-h ledger and the summary? (CEO + Legal)
6. ★ **HR-11 / CA-04: exam times or credited times.** Should the punch note and calendar show the exam times or the credited 15-min-early window? (CEO + Legal)
7. ★ **HR-04: My hours shows only this week**, but most claims fall next week. It needs a week switcher. (CEO)
8. **OE-09 / OE-10: Open exams never refreshes.** Spots left goes stale and newly opened exams stay hidden. Claim also stays active offline. (CTO)
9. **CI-03 / CI-17: the check-in screen doesn't open by itself at T−30**, and a checked-in exam vanishes after a reload. (CTO)
10. **NT-14 / SI-21: push devices are not unregistered at sign-out**, so lab and shared computers keep getting alerts. (CTO)
11. ★ **PC-18: multi-room exams.** Nothing says which ISA goes to which room. (CEO)
12. ★ **CI-23: walk-in substitute.** There is no path for a covering ISA who never claimed. (CEO)
13. ★ **IM-18 / TP-06 / TP-07: access end dates.** The term end must cover finals; define the end date as 23:59 org time; a slot must end before access ends. (CEO)
14. ★ **CN-07 / CN-09 / CN-10: changed and cancelled slots on My slots.** How long "Changed" shows, repeated changes, and cancelled cards. (CEO)
15. **MS-07: the late-drop warning is computed once**, so it is wrong if the sheet stays open across the 24-h mark. (CTO)
16. **CA-12 / HR-12: "Copied" shows even when the copy failed** (punch note and calendar link), so ISAs paste nothing into the timesheet. (CTO)
17. **AP-06: busy-time weekdays are 0–6 on screen and 1–7 in Rules**, so Sunday blocks fail. (CTO)
18. **OC-12 / OC-13: withdraw has no confirm and no double-tap guard**, and `NEEDS_WORKER_RECONFIRM` has no screen. (CTO + Legal)
19. ★ **OC-21: the coordinator's over-20 decision screen** is not designed (sort, fields, decline codes). (CEO + Legal)
20. ★ **CA-11 / CA-13: the calendar feed.** Rotate and revoke act without a confirm, and the copy wrongly promises instant updates. (CEO + Legal)
21. ★ **IM-12: a mid-term re-import that creates clashes** with slots ISAs already hold. (CEO)
22. ★ **MP-07: a mistaken Mark present can't be undone** by the host. (CEO + CTO)
23. ★ **RT-05: legal holds.** Who places them, how, and the storage path. (CEO + Legal)
24. **RT-06 / RT-07 / RT-08: retention.** It must be set before activation, backup retention must be disclosed, and 30-day log retention configured. (CTO + Legal)
25. ★ **NT-07 / NT-08 / NT-09: quiet hours.** The explanation copy, personal quiet hours, and whether reminders are held. (CEO + Legal)


## Addendum 2026-12-17 (CEO decisions P-52 to P-56)

- **NS-07:** no-show minutes drop out at once and come back if the no-show is corrected (P-52).
- **HR-04:** week switcher covering last week, this week and the next two weeks (P-53).
- **PC:** undo "Mark present" within 10 s (P-54).
- **CI and PC:**
  - Check-in opens by itself at start − 15 min and closes at start + 10 min, with one 10-minute extension.
  - The professor gets a pop-up and a pinned home-screen card.
  - "Late" means after the exam start.
  - Open item: when no code was ever shown, the exam shows "Check-in not run" (P-55, P-56).
- **App-wide time rules (P-56 (5)):**
  - UTC is stored; every time is shown in the org's zone with the zone label, plus a second line in the device's zone when it differs.
  - Daylight-saving handling is correct and the server decides windows, with clock-skew correction.
  - Calendar files carry the TZID.
  - Every feature's tests cover DST days, midnight crossings, a device in another zone and a skewed device clock.
