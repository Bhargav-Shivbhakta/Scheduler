# Hard cases for each block

Three reviewers read the code from before 28 December and wrote down what it had taught us. The code is not used. These cases become tests in the block they belong to.

`[ask]` means that a number or choice needs a yes from the CEO first. The names in brackets are files in `old/`, or in old branches.

## 1. Clean start
- A file over the line limit, a new import from old/, and each forbidden folder link (by path or by package name) is stopped; each check is proven with a bad sample file. (tools/lint-rules/eslint-config.test.ts, files.test.ts)
- .env files, database dumps, a database address with a password, API keys and service-account files are stopped; a large plain number such as a week in milliseconds is not mistaken for an ID. (tools/lint-rules/forbidden-files.test.ts, faculty-ids.test.ts)
- Pack words such as student, TA, semester or syllabus are stopped inside engines. (tools/lint-rules/forbidden-words.test.ts)
- A rule with no real passing test fails the build; an empty tagged test group does not count; old/ is not scanned. (tools/rule-inspector/inspect.test.ts, scan.test.ts)
- After old code moves, no old deploy job can start from a push or a timer. (code: .github/workflows/deploy-*.yml)
- Automatic jobs use pinned action versions, keep no checkout credentials, scan full history for secrets and audit packages. (code: .github/workflows/ci.yml)
- Test data holds no real university email address. (branch t3-003: screens/admin/admin-static.test.ts)

## 2. Database
- A date that does not exist (30 February) is refused, never moved to March. (engines/rules/time-zone-and-keys.test.ts; gap found in review)
- Each table has a who-may-read case for every role, and another university reads nothing. (platform/firebase/rules-tests/*.rules.test.ts)

## 3. The gate
- At most 10 claim attempts by one person in any 10 seconds, counted on the server (T-35). (engines/booking/claim-limits.test.ts)
- A failed-try counter still counts when the action itself is refused and rolled back. (engines/attendance/check-in-limits.test.ts)
- When the server is busy the app retries at most twice, at least 1 second apart, with the same receipt. [ask] (code: apps/web/src/api/client.ts, limiter.ts)
- A log line holds only action name, result code and duration; never a path, person, token or typed text. (apps/functions/src/guard-with.test.ts)
- History never holds codes, tokens, ID numbers or grades, checked in values as well as field names; fields like "reason code" or "student count" are still allowed. (engines/audit/sanitize.test.ts; gap found in review)
- A protected record is returned only after the look is saved, with fixed codes for who, why and on what basis; if saving fails, nothing is returned. (engines/audit/read-audited.test.ts, disclosure.test.ts)

## 4. Look and frame
- A second tap while the first is still running is ignored; a slow answer for the old week never replaces the new week. (branch t3-003: apps/web/src/app/latest.test.ts)
- Times show the university zone, add "your time" when the phone differs, and are right on both clock-change nights and past midnight. (apps/web/src/time-zones.test.ts)
- Empty or impossible dates and negative durations show an error, never 1900 or "-1 hours". (apps/web/src/time.test.ts; gap found in review)

## 5. People and sign-in
- A second login cannot take over a person who already has one. (engines/identity/signin.test.ts)
- A sign-in made before a removal is refused, and an ended login is checked on every action. (engines/identity/session.test.ts)
- Another university's login is refused; coordinator rights are withheld without the second step. (engines/identity/session.test.ts, access-session.test.ts)
- A session ends after 12 hours idle or 7 days. [ask] (apps/web/src/auth/session.test.ts)
- Unknown, unlisted and ended accounts all get the same answer. (engines/identity/signin.test.ts)
- Email link: 3 in 15 minutes and 10 a day per address, resend after 60 seconds, valid 60 minutes (59:59 works, 60:00 does not). [ask] (engines/identity/trial-link.integration.test.ts)
- An unlisted address is refused before any counter moves. (engines/identity/trial-signin.integration.test.ts)
- Look-alike domains are refused; capitals in the allowed list and an apostrophe in a name work; double dots are refused. (engines/import/refuse.test.ts; gaps found in review)
- Do subdomains of the university count? [ask] (engines/import/refuse.test.ts)
- Sign-in keeps the email address and whether it is verified. (platform/firebase/auth.test.ts; gap found in review)
- A job that lasts through a date ends at 0:00 the next local day, also when that day has 23 or 25 hours. (engines/identity/access-time.test.ts)
- After signing in, a person returns only to a page inside the app. (apps/web/src/app/return-to.test.ts)

## 6. Timers and alerts
- A failed email is sent again once; a crash never sends it twice; if only the phone alert failed, the email is not repeated. (engines/notifications/sender.test.ts)
- An email service that never answers is cut off; "try later" and "never" are told apart; the same message key is sent on the retry. (platform/firebase/email-http.test.ts; gaps found in review)
- Two different long message keys never replace each other's phone alert; a dead phone token is forgotten. (platform/firebase/fcm-push.test.ts, engines/notifications/devices.test.ts)
- The same event handled twice queues nothing twice. (engines/notifications/enqueue.test.ts, consumer.test.ts)
- Everyone eligible gets an open-spot alert at the same moment, in random sending order. [ask: adds no claim delay] (engines/notifications/fairness.test.ts)
- Quiet hours 22:00 to 07:00: start counts, end does not, and release is at 07:00 local on both clock-change nights. [ask hours] (engines/notifications/quiet.test.ts; bug found in review)
- Open-spot alerts wait through quiet hours unless the start is within 24 hours; required notices only when more than 12 hours away. [ask] (engines/notifications/delivery.test.ts)
- A personal alert has fixed, empty-of-detail title and subject; a coordinator alert names no worker; a notice with a missing value is not sent. (engines/notifications/render.test.ts)
- A decision or undo cancels every waiting reminder, escalation and delayed notice; no reminder is set for a time already past. (engines/notifications/attendance-contest.test.ts)
- One stuck item never stops the rest or starves newer ones, however old it is. (engines/attendance/close-out-stuck.test.ts)
- Calendar link: only a fingerprint of the link is stored; reset ends the old one; every bad link gets the same empty "not found"; rate limited; never logged; ends with the job. (engines/notifications/feed.test.ts)
- Calendar file: own shifts only, class, exam, room and times; long lines fold at 75 bytes; line breaks and control characters in names cannot add lines; end after start; times in world time; a moved exam keeps its identity, a dropped one disappears. (engines/notifications/ics.test.ts; gaps found in review)
- Do past shifts stay in the personal calendar? The old feed removed them after a day. [ask] (code: apps/functions/src/notifications-feed.ts)
- Nightly check: one run per local date from 02:00, catch-up until 06:00, then marked missed. [ask] (branch t2-015: engines/health/schedule.test.ts)
- The nightly repair never re-sends a first-come alert or an expired notice; totals are rebuilt only when two sources agree; an unreadable legal hold stops deleting. (branch t2-015: engines/health/decisions.test.ts, holds-limits.integration.test.ts)

## 7. Semester and classes
- Weeks start Monday 0:00 local, including 53-week years and clock-change weeks. (engines/rules/weeks.test.ts)
- A week crossing a month end is split (28-30 September and 1-4 October 2026; 28 December 2026 is week 2026-W53). (engines/reporting/periods.test.ts; branch t3-003: apps/web/src/api/week-bounds.test.ts)
- What happens to a time that is skipped or repeated on a clock-change night? [ask] (engines/rules/time-zone-and-keys.test.ts)
- A weekly class is placed on local dates and keeps its clock time across March and November. (engines/rules/weeks-and-buffers.test.ts)
- Own blocked time: at most 200; a one-off lasts at most 14 days and ends in the future; extra fields are refused; uploaded class times cannot be removed. [ask numbers] (engines/calendar/busy.test.ts)
- Blocking time over a held shift saves and warns, and never changes the shift. (engines/calendar/busy.test.ts)

## 8. Post an exam
- "Opens 10 days before" is the same local clock time on both sides of March and November. (engines/rules/timing.test.ts; bug found in review)

## 9. Claim a shift
- A class ending exactly when a shift starts is no overlap apart from walking time; a 30-hour or 3-day event is checked on every date it touches. (engines/rules/eligibility-conflicts.test.ts)
- "I'm not in this class" is kept even if the claim then loses the race; it records the text version; another person's yes does not count; someone known to be in the class is refused and never asked. (engines/booking/enrol-confirm.test.ts)
- A spot held for a request looks to professors and students exactly like any held spot, field by field. (engines/booking/overcap/neutral-hold.test.ts, engines/booking/slot-privacy.test.ts)

## 10. Check-in and hours
- A code changes every 60 seconds; the previous one works 10 seconds more [ask]; leading zeros count; a QR names no person. (engines/attendance/code.test.ts)
- A change of the secret key does not break codes on screen (70 seconds overlap). [ask] (engines/attendance/keys.test.ts)
- 5 wrong tries a minute; a second check-in returns the first time; nobody asks for their own code; codes are never logged. [ask the 5] (engines/attendance/check-in-limits.test.ts, current-code.test.ts)
- Opens 15 minutes before (that instant counts), closes 10 minutes after the start (that instant does not) [ask the close]; one extension of 10 minutes, never past the end. (engines/attendance/check-in-window.test.ts)
- "Late" comes only from a person's own code, and never because the host showed codes late. [ask: check-in now opens by itself] (engines/attendance/late.integration.test.ts)
- "Present" can be undone for 10 seconds (plus 2 for the network [ask]); an undone one never counts and is never announced. (engines/attendance/undo.integration.test.ts)
- If check-in never ran, nobody is missing; people are confirmed within 24 hours. (engines/attendance/not-run.integration.test.ts)
- Nobody confirms their own attendance. (engines/attendance/decider.test.ts)
- A screen never shows a dead code, stops 2 seconds before the server does [ask], blanks when hidden, fetches one at a time and keeps the phone awake while showing. (branch t3-002: apps/web/src/screens/host/code-machine.test.ts)
- A phone clock an hour wrong does not change what counts, and a cached answer never sets the clock. (apps/web/src/api/clock.test.ts)
- A scanned text is never read as "any six digits"; a code for another exam is refused; after 15 seconds offer the PIN [ask]. (apps/web/src/screens/scan.test.ts)
- Leaving the screen while the phone still asks for the camera leaves the camera off. (apps/web/src/screens/scan.test.ts)
- A professor gets the same refusal for "not yours" and "does not exist"; an email address is never shown as a name. (branch t2-019: engines/attendance/host-view.test.ts)
- Repeat looks at the same room within 15 minutes make one record. [ask: "every look is logged"] (branch t2-019: engines/attendance/host-view.test.ts)
- Until someone confirms, screens say "No check-in recorded", never "no-show". (branch t3-002: apps/web/src/screens/host/host-copy.test.ts)

## 11. Backups and TAs
(none found)

## 12. Grading and work
(none found)

## 13. Upload lists
- A list with names, grades, scores, student numbers (also written with dashes or ".0"), birthdays or visa status is refused whole; a harmless value like "L1" is not. (engines/import/refuse.test.ts, refuse-words.test.ts, refuse-normalise.test.ts; gaps found in review)
- "Thu", "Sat", "M-F" and "9 AM" are read correctly or refused, never silently turned into other days. (engines/import/parse.test.ts; bug found in review)
- Excel time and date cells read as times and dates; the first tab of the workbook is read; unusual but valid files work. (engines/import/xlsx-dates.test.ts; bugs found in review)
- Are stored formula results read, or left empty? [ask] (engines/import/parse.test.ts)
- A zip bomb, a lying size, a password or a broken archive is refused quickly. (engines/import/parse.test.ts)
- A Windows-saved file keeps é; semicolon files are understood or refused; binary files and open quotes are errors; nothing is ever cut short silently. (engines/import/parse.test.ts; gaps found in review)
- Limits: 5 MB, 20,000 rows, 80 columns, 50 MB unpacked. [ask] (engines/import/parse.test.ts)
- The heading row is found within the first 12 rows and SDSU export heading names are understood; in-person plus online lab rows count once. (engines/import/analyze.test.ts)
- Faculty ID numbers are used to match and then gone; an error message names the column, never the cell. (engines/import/privacy.integration.test.ts)
- The uploaded file is deleted after 7 days and no old versions are kept. [ask] (code: tools/lint-rules/import-bucket.ts)

## 14. Requests
- Three yeses in one week, then the shifts are dropped in any order: the week ends the same, the return never takes it above 20 hours, no minute is lost. [ask: what is given back] (engines/hours/restore-stacked.test.ts, restore-orders.test.ts)
- Legal rereads two sentences: hours above plan are reported, recorded and paid; an ended request was neither a decline nor a drop. (engines/booking/overcap/text.test.ts)
- A dispute is possible for 21 days, only by the person, once per record. (engines/attendance/contest.test.ts)
- The one deciding should answer in 14 days (7 for "late"), with reminders 3 days and 1 day before, then it goes up; nothing is decided automatically. [ask] (engines/attendance/contest.test.ts, engines/notifications/attendance-contest.test.ts)
- Confirming someone present closes their open dispute. (engines/attendance/moot.test.ts)

## 15. When exams change
- Moving an exam never takes a shift away for "3 a week, 1 a day"; the 20 hours and overlaps still apply, and the person's old minutes are not counted twice. (engines/booking/change-caps.test.ts)

## 16. Pay and numbers
- A cell starting with = + - @ (also full-width), tab or line break cannot run as a formula; semicolons are quoted; names show correctly in Excel; negative corrections can be written. (engines/reporting/csv.integration.test.ts; gaps found in review)
- Every export says it is not a timesheet, and every export or refusal is logged with its purpose. (engines/reporting/exports.integration.test.ts)
- An export needs the person to confirm the handling notice. [ask] (engines/reporting/exports.integration.test.ts)
- A department's over-20 list never shows another department's minutes. (engines/reporting/over-cap.integration.test.ts)

## 17. Messages and inbox
(none found)

## 18. Safe reports
(none found)

## 19. Coordinator and university
- Deleting: no schedule means keep; the longest period wins; held records stay; a hold on a person also keeps entries naming nobody; bad input deletes nothing. (engines/audit/retention.test.ts, retention-holds.test.ts)

## 20. Quarters owner
- A problem item closes only after a check that looked through every page, and a check that could not run is shown. (branch t2-015: engines/health/decisions.test.ts)

## 21. Add-ons
(none found)

## 22. A whole test semester
(none found)

## 23. Security and privacy
- No check-in code or record ends up in browser storage, the address bar or the console. (branch t3-002: apps/web/src/screens/host/host-privacy.test.ts)

## 24. Every device, every screen
(none found)

## 25. Ready for the trial
- A release build fails if it still holds pretend data, draft legal text or placeholder names. (apps/web/src/production-build.integration.test.ts)
- Tools that delete or deploy refuse to run on the wrong project, and nothing reaches the real place without the release check. (tools/lint-rules/deploy-gate.integration.test.ts, deploy-script.test.ts)

## Dropped because today's decisions say otherwise
Old staffing steps; credit rounded to half hours; a scan sent later is refused; no scan means no-show; a walk-in over the limit is refused; 5 send attempts; weekly email digest; 30 days of full reading after leaving; no free-text field anywhere.
