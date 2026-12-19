# Legal copy review — T3-002 professor (host) screens (as built) — 2026-12-17

Reviewer: Legal team (Claude Opus, fresh session). **This is not legal advice.** It spots issues
and prepares questions for a human lawyer (decision T-14).

**Verdict: no High open.** M1 and M2 must be fixed before testers are invited (P-65). M3 must be
done before the merge. The Lows can follow in the same PR or the next one.

## 1. Scope

PR #24, branch `phase3/t3-002-professor-screens` at `c5cbb4c`, read in a fresh worktree. I read
the code and copy only and changed no code. I did not run the tests; the verifiers run them.

Read: `CLAUDE.md` privacy rules; `docs/tasks/T3-002-professor-screens.md` with its "Legal required
changes (folded)"; the pre-review `2026-12-17-T3-002-003-spec-prereview.md` (L3-n, §4.1, §4.3);
the T2-016 build review `2026-12-17-T2-016-attendance-changes.md` (on `main`; L16-8, L3 there,
R2-n); `docs/legal/drafts/privacy-notice.md`; `apps/web/src/strings.json` (every `host.*` key,
the new `errors.*`, `trial.*` and `legal.a11y`); every file in `apps/web/src/screens/host/`;
`HostMore.tsx`, `Legal.tsx`; the mock host server (`api/mock/host-core.ts`, `host-walkin.ts`),
`api/client-host.ts`, `api/types-host.ts`, `api/errors.ts`; the R-CHK-019 guard change
(`engines/attendance/privacy.integration.test.ts`, commit `c5cbb4c`); decision T-84. Law was not
re-checked on the web today.

## 2. Checks asked for

| Check | Result |
| --- | --- |
| **Every §4.1 sentence, word for word** | **Met.** All 40 keys match §4.1 and §4.3. `{date time}` is written `{when}` (T-84 (5)), which is acceptable. `+10 min`'s accessible name is "+10 min: Keep check-in open 10 more minutes" (T-84 (9)); approved, because WCAG 2.5.3 needs the visible text first. |
| **Builder-written sentences** (not in §4.1) | Reviewed one by one in section 4. Three changes (L1, L2 below, and `legal.accessibilityText` in M1); all others approved. |
| **Professor sees only their own exam's roster** | **Met.** `attendance.hostView` (mock) returns `personId, displayName, status, at?, afterStart?`, plus `checkinPath`/`confirmedAt` only for the caller's own undoable mark. No email, ID number, hours, hold, score, contest or correction detail (T2-016 L3: `lateContest` is not shown), and no other exam. Another host's event gives `NOT_AUTHORIZED` with "This exam isn't one of yours." and never says whose it is. Each `hostView` writes the T-22 disclosure with the trial labels (`trial_participant`, `trial_consent`). Walk-in search returns display names only, at most 5, at most 10 searches, audited with the query length only. Exam detail (S9) shows only that exam's assignees. |
| **No ID number (P-59)** | **Met.** Step 3 has the ID instruction, the required tick and the no-ID line and nothing else: no text or number field. The client sends exactly `eventPath, absentPersonId, walkInPersonId, attested: true` (`client-host.ts`, `http/map.ts`), and the mock refuses any other key set with `RECORD_INVALID`. |
| **Refusal reason (L3-5)** | **Met on the screen.** `hostErrorText` maps `WALKIN_NOT_ELIGIBLE` to the fixed sentence and never uses `error.message`, so even a stray `details.reason` would not be shown. |
| **"Check-in not run" (P-57)** | **Met.** S6 shows only for the server state `not_run`; the confirm sheet lists only `not_run` people; "Wasn't here" says the coordinator decides. |
| **"late" (P-66, P-55 (5))** | **Met.** Only `host.checkin.afterStart`, in the muted text style, with the same neutral `info` icon as every other non-checked-in row and no warning colour. Shown only when the server sets `afterStart` (own code). No count, sort or filter on it in `screens/host/`. The words "too late" appear only about the professor's own action (undo, Mark present), never about an ISA. Accepted. |
| **No-show wording (L3-9)** | **Met.** No displayed host string says "no-show", "absent", "missed" or "failed". `{absent}` is a placeholder name and `'absent'` a wire value; neither is shown. |
| **Hours and pay** | **Met, one Low.** No host copy states hours or pay as certain or calls the app a timesheet. `trial.banner` says "Hours here are not used for pay." `host.walkin.sent` speaks of "the hours" moving; I tighten it to speak only of the app's record (L1, as in T2-016 L16-8). |
| **Trial (L3-15)** | **Met.** The shell shows `trial.banner` when `session.trial`; the editor shows `trial.editorNote`. |

## 3. P-70: "No check-in recorded" on the professor's view

**Wording: acceptable.** It is the label already required for ISAs (T11-2, R13-7): factual, says
only what the app does not have, and makes no claim that the ISA was absent.

**Visibility: acceptable**, with these conditions, all met as built:

1. Only to a host of that exam, through the audited `hostView`; never in any list across exams,
   never counted or totalled.
2. Same neutral style as other statuses (text plus the `info` icon; no warning colour).
3. The professor is the person who can fix it: on the pinned card the row offers Mark present
   until end + 24 h, next to `host.checkin.closed` ("You can still mark people present until…").
   That need to act is the legitimate educational interest for showing it.
4. No contest or correction detail travels with it; after a correction the host sees only the
   current status.
5. The guard still bans the status in every non-host screen, and it stays out of every ISA
   screen except the ISA's own record.

**Note on the description.** The status appears **after** the window closes (the mock sets it at
close when check-in ran), on the pinned card until the exam's end and on the exam detail (S9)
afterwards, not "during the check-in window". That is still acceptable, for the reasons above.
The decision text should say so (M3).

## 4. Findings

| # | Risk | Finding | Required change |
| --- | --- | --- | --- |
| M1 | **M** *trial* | `legal.accessibilityText` (the Accessibility page, now linked from the professor's More) says "Scheduler is built to meet WCAG 2.1 level AA". That reads as a conformance claim before any human audit, which L3-17 (a) forbids (B-24). It also conflicts with the approved `legal.a11y` beside it. | Replace with the text in section 5. |
| M2 | **M** *trial* | `HostMore.tsx` fills `legal.a11y`'s `{privacyContact}` with `legal.contact`, which is the whole sentence "Questions about your data: contact …". The screen then reads "tell us at Questions about your data: contact … and we will help you another way." It is a garbled legal line. | Fill `{privacyContact}` with the raw contact (`legal.privacyContact`, as `useLegalText` does), not the sentence. Add a test that the rendered line contains no "Questions about your data". |
| M3 | **M** | P-70 is in the guard comment and the commit message, but **not** in `docs/decisions/README.md` on this branch. CLAUDE.md requires every decision to be written down with date and who decided. | Add P-70 (CEO, 2026-12-17): "The exam's own host may see 'No check-in recorded' on the host view (pinned card after the window closes, and exam detail), in `types-host.ts`, `mock/host-core.ts` and `window-model.ts` only; every other screen stays banned (R-CHK-019). Legal review `2026-12-17-T3-002-professor-screens.md` §3." |
| L1 | L | `host.walkin.sent` says "The hours move to {walkIn}". The app speaks only about its own record, never time worked or pay (T2-016 L16-8, L13-5); after T-82 the coordinator may also still decline or the request may expire. | New text in section 5. |
| L2 | L | `errors.EXTENSION_NOT_POSSIBLE` says "past the end of the exam", while `host.checkin.cantExtend` says "past the exam's end". Two sentences for one rule. | Use the `cantExtend` text for both. |
| L3 | L | `MarkFlow.tsx` `undo()` shows `host.mark.undoExpired` ("It's too late to undo…") for **any** failure, including offline or a network error, while the undo may still be possible. The professor is told the record is final when it is not. | Show `undoExpired` only for `UNDO_EXPIRED`; for anything else use `hostErrorText(error, tz)` and keep the Undo bar while time remains. |
| L4 | L | `host.prefs.types.examReminder` ("Reminders before my exams") is a switch for a reminder that is not sent yet (T-80 (5)). A professor may rely on a reminder that never comes. | Until the sender exists, hide that switch, or add "Coming soon" after the label. |
| L5 | L | Privacy notice §7 still says professors' views are "not yet logged". `hostView` now writes a disclosure (pre-review §8). | Documentation team: apply the pre-review §8 edits to `docs/legal/drafts/privacy-notice.md`. |

Not findings: the walk-in search names list is accepted as limited by L3-6; S9 keeps showing a
past exam's statuses to its own host, which is reasonable for the confirmer and is logged.

## 5. Copy table: every key, final text

"Approved" = keep the built text. Rows marked **Changed** need the new text.

### 5.1 §4.1 keys (all approved as built)

| Key | Final text |
| --- | --- |
| `host.checkin.openPopup` | Check-in is open for {course} {exam}. |
| `host.checkin.closes` | Check-in closes at {time}. |
| `host.checkin.left` | {n} min left |
| `host.checkin.extend` | +10 min |
| `host.checkin.extendName` (accessible name, rendered "+10 min: …") | Keep check-in open 10 more minutes |
| `host.checkin.extended` | Extended once. Check-in now closes at {time}. |
| `host.checkin.cantExtend` | Check-in can't be extended past the exam's end. |
| `host.checkin.closed` | Check-in closed. You can still mark people present until {when}. |
| `host.checkin.afterStart` | Checked in at {time}, after the exam started |
| `host.code.hint` | Scan with the {product} app: Check-in → Scan code. |
| `host.code.next` | New code in {n} s |
| `host.code.changing` | Code changing… |
| `host.code.expired` | Code expired — Refresh |
| `host.code.refresh` | Refresh |
| `host.code.refreshing` | Refreshing… |
| `host.code.wakeLock` | Keep your screen on while ISAs check in. |
| `host.code.offline` | You're offline, so codes can't refresh. Mark present also needs a connection. You can mark people present until {when}. |
| `host.code.checkedIn` | Checked in at {time} ✓ |
| `host.code.cancelled` | This exam was cancelled. |
| `host.mark.title` | Mark {name} present? |
| `host.mark.body` | This records that {name} was here for {exam}. Only mark people you saw here. |
| `host.mark.reasons.*` | Phone or device problem · Code didn't work · No phone with them · Other |
| `host.mark.undo` | {name} marked present. Undo |
| `host.mark.undone` | Undone. {name} is not marked present. |
| `host.mark.undoExpired` | It's too late to undo. Ask your department coordinator to correct it. |
| `host.walkin.button` | Someone else is here |
| `host.walkin.step1` | Which assigned ISA isn't here? |
| `host.walkin.step2` | Who came instead? Search the ISAs in {unit}. |
| `host.walkin.idCheck` | Ask to see their SDSU ID card, or another photo ID if they don't have it. Check only that the photo matches the person and the name matches the name shown here. Ask everyone who comes instead in the same way. Don't type, copy or photograph the card or any number on it, and don't look at other details on it. |
| `host.walkin.attest` | I saw their photo ID in person. The photo matches this person and the name matches {walkIn}. |
| `host.walkin.noId` | If they can't show a photo ID, don't confirm. Tell your department coordinator instead. Nothing changes for {absent} until the coordinator decides. |
| `host.walkin.confirm` | {walkIn} is here instead of {absent} |
| `host.walkin.sent` | **Changed (L1):** Sent to your department coordinator. {walkIn} is recorded for this shift only if they approve. |
| `host.walkin.refused` | The app can't record {walkIn} for this shift. Nothing has changed for {absent}. Your department coordinator has been told. |
| `host.notRun.card` | Check-in not run. Confirm who was here by {when}. |
| `host.notRun.was` / `.wasnt` | Was here / Wasn't here |
| `host.notRun.note` | Nobody is recorded as missing, because check-in didn't run. If you choose "Wasn't here", your department coordinator decides what is recorded. |
| `host.exams.shortNotice` | Short notice: there may not be enough ISAs for this exam. |
| `host.exams.locked` | Locked. Ask your department coordinator to change it. |
| `host.exams.frozen` | This exam can't be changed once check-in opens. |
| `host.exams.cancelBody` | Cancel {exam}? Assigned ISAs are told and their shifts are released. This is not a drop for them. |
| `host.prefs.quiet` | Alerts about open spots wait until 7:00 AM, unless the exam is within 24 hours. Everyone gets them at the same time. |
| `errors.ALREADY_EXTENDED` | Check-in has already been extended once. |
| `errors.UNDO_EXPIRED` | It's too late to undo. Ask your department coordinator to correct it. |
| `errors.WALKIN_NOT_ELIGIBLE` | The app can't record {walkIn} for this shift. Nothing has changed for {absent}. Your department coordinator has been told. |
| `errors.CHECKIN_NOT_OPEN` | Check-in isn't open yet. It opens at {time}. (Without a time: "Check-in isn't open yet.") |
| `errors.CHECKIN_CLOSED` | Check-in has closed. You can still mark people present until {when}. (Without a time: "Check-in has closed.") |
| `host.errors.RATE_LIMITED_SEARCH` | Too many searches for this exam. Tell your department coordinator who came instead. |
| `trial.banner` | Trial — not official. Departments still assign proctors the usual way. Hours here are not used for pay. |
| `trial.editorNote` | This is a trial. Keep arranging proctors for this exam the usual way. No exam depends on this app. |
| `legal.a11y` | Accessibility: we are working to meet WCAG 2.1 AA. If something is hard to use, tell us at {privacyContact} and we will help you another way. (Fill with the raw contact: M2.) |

### 5.2 Builder-written keys

| Key | Ruling | Final text |
| --- | --- | --- |
| `errors.EXTENSION_NOT_POSSIBLE` | **Changed (L2)** | Check-in can't be extended past the exam's end. |
| `errors.SUBSTITUTION_EXISTS` | Approved | A walk-in has already been recorded for this shift. |
| `errors.RECORD_INVALID` | Approved | That record can't be saved. Check what you entered and try again. |
| `host.errors.WINDOW_CLOSED` | Approved | It's too late to mark people present here. Ask your department coordinator to correct the record. |
| `host.errors.EVENT_CHANGING` | Approved | Your department is changing this exam. Try again in a moment. |
| `host.errors.NOT_AUTHORIZED` / `host.state.notYours` | Approved | This exam isn't one of yours. |
| `host.state.noAccess` | Approved | This area is for professors. Your account doesn't have a professor view. |
| `host.state.loading` / `.offline` / `.retry` / `.home` / `.empty` | Approved | Loading your exams / You're offline. Exam times and check-in need a connection. / Try again / Go to Home / Nothing to show. |
| `host.nav.*`, `host.titles.*`, `host.role.*` | Approved | Home · My exams · More; Home · My exams · Exam · Check-in codes · Notifications · Not available; View as · ISA · Professor · Switch view |
| `host.home.*` | Approved | Today · Next 7 days · No exams in the next 7 days. · Room · Map · My exams |
| `host.checkin.opensAt` | Approved | Check-in opens at {time}. |
| `host.checkin.heading` / `.showCodes` / `.markPresent` | Approved | Check-in / Show codes / Mark present |
| `host.checkin.noIsas` | Approved | No ISAs are assigned to this exam. |
| `host.checkin.isaList` / `.rowLabel` / `.checkedAt` | Approved | ISAs for {exam} / {name}: {status} / Checked in at {time} |
| `host.checkin.popupOpen` / `.popupClose` | Approved | Open check-in / Dismiss |
| `host.checkin.offlineLine` | Approved | You're offline. Mark present, walk-ins and +10 min need a connection. |
| `host.status.assigned` | Approved | Waiting |
| `host.status.checked_in` | Approved | Checked in |
| `host.status.no_check_in` | Approved (P-70, §3) | No check-in recorded |
| `host.status.not_run` | Approved | Check-in not run |
| `host.status.substitute_pending` | Approved | Walk-in waiting for approval |
| `host.code.title` / `.digits` / `.pin` / `.blank` | Approved | Code for {name} / Code for {name}: {digits} / PIN / Code hidden |
| `host.code.allIn` | Approved | Everyone has checked in. |
| `host.code.prev` / `.nextIsa` / `.position` / `.back` | Approved | Previous ISA / Next ISA / {n} of {total} / Back to check-in |
| `host.code.liveNew` / `.liveExpired` | Approved | New code / Code expired |
| `host.code.closedNow` | Approved | Check-in has closed. You can still mark people present. |
| `host.mark.legend` | Approved | Why are you marking them present? |
| `host.mark.confirm` / `.cancel` | Approved | Mark present / Cancel |
| `host.mark.undoFor` | Approved | Undo available for 10 seconds |
| `host.mark.undoName` | Approved | Undo marking {name} present |
| `host.mark.justIn` | Approved | {name} just checked in |
| `host.mark.offline` | Approved | Marking present needs a connection. |
| `host.walkin.title` | Approved | Someone else is here |
| `host.walkin.noMatch` | Approved | No active ISA in {unit} matches that name. |
| `host.walkin.search` / `.searchButton` / `.shortQuery` / `.pick` | Approved | Search by name / Search / Type at least 2 letters. / Choose {name} |
| `host.walkin.stepOf` / `.next` / `.back` / `.cancel` / `.done` | Approved | Step {n} of 3 / Next / Back / Cancel / Done |
| `host.walkin.tickFirst` | Approved | Tick the box above to continue. |
| `host.walkin.offline` | Approved | Recording a walk-in needs a connection. |
| `host.notRun.open` / `.title` / `.save` / `.saved` / `.choose` / `.offline` / `.legend` | Approved | Confirm attendance / Confirm attendance / Save answers / Saved. / Answer for each ISA. / Confirming needs a connection. / {name} |
| `host.exams.empty` | Approved | No exams posted for {course} yet. Post one. |
| `host.exams.noOfferings` | Approved | You're not listed as the instructor of any class in {unit}. Contact your department coordinator. |
| `host.exams.post` / `.change` / `.cancel` / `.detail` / `.title` / `.courseHeading` | Approved | Post an exam / Change / Cancel exam / See who is assigned / My exams / {course} |
| `host.exams.state.*` | Approved | Posted · Locked · Check-in open · Done · Cancelled |
| `host.exams.slots` | Approved | {filled} of {needed} ISAs |
| `host.exams.cancelLegend` / `.cancelConfirm` / `.keep` / `.cancelled` | Approved | Why are you cancelling? / Cancel this exam / Keep exam / Cancelled. |
| `host.exams.cancelReasons.*` | Approved | The schedule changed · The class was cancelled · The room isn't available · I can't be there · I posted it by mistake · Other |
| `host.editor.*` | Approved | Post an exam · Change exam · Kind · Midterm · Final exam · Quiz · Other · Date · Start · End · Room · In person · Extra ISAs · Times are in {zone}. · Filled in from the class meeting. · Save · Cancel · Reload the exam · Saved. · No rooms are listed for {unit}. · The end must be after the start. |
| `host.editor.conflict` | Approved | This exam was changed by someone else. Your entries are kept below. Review them and save again. |
| `host.detail.*` | Approved | No ISAs have claimed a spot yet. · Assigned ISAs · Back to My exams |
| `host.prefs.intro` / `.optional` / `.required` / `.note` / `.saved` | Approved | Notices about your exams. Required notices can't be switched off. / You can switch these off / Required notices / Always on / Saved. |
| `host.prefs.types.examReminder` | Approved, see L4 | Reminders before my exams |
| `host.prefs.types.checkinOpen` / `.notRun` / `.examChanged` | Approved | Check-in is open for my exams / Check-in didn't run / My exam was moved or cancelled |
| `host.more.group` | Approved | About and privacy |
| `legal.accessibilityText` | **Changed (M1)** | Scheduler aims to meet WCAG 2.1 level AA on phones, tablets and computers. It has not yet had a full accessibility audit. If something on a screen is hard to use, tell {privacyContact} and we will help you another way. Say which screen and what got in the way. Don't add any personal or health details. |

## 6. Questions for the human lawyer

None new. Pre-review §9 questions 3 (in-person photo-ID check) and 4 (lateness record before
labour relations is consulted) still stand.

## 7. Sources

34 CFR 99.3, 99.31(a)(1), 99.32(d); 28 CFR 35.200; WCAG 2.1 SC 2.2.1, 2.5.3; as cited in the
pre-review. Not re-checked on the web today.
