# Still open

**Approval of screens and design**
- [ ] Professor side as a whole: NOT approved.
- [ ] Architecture page as a whole: NOT approved.
- [ ] Student Home after the added shortcuts row, and on all other layouts and devices: waiting.
- [ ] Changes to student, professor and coordinator screens of 23 to 25 December: no yes recorded, except the items in the table.
- [ ] On 28 December the CEO calls the mockup final (N-79). The notes do not say whether this approves the screens listed above.
- [ ] Four screens not yet in the mockup (a TA runs a room, the professor signs it, saying yes to leading a room, the safe link after leaving): may they be added?

**Waiting for an answer**
- [ ] Location (N-104) against the old rule R-CHK-022: legal check, SDSU's agreement, and what happens for a student without a phone. Until then the professor can still mark a person present.
- [ ] Location limits to tell everyone: a web app gets a position only while it is open, and a phone knows the building, not the room.
- [ ] Limit of 5 starred exams (N-106) and 30 days signed in (N-105): the CTO's numbers, not confirmed.
- [ ] The architecture doesn't have access by email, sign-up, the weekend question, device list and location yet. Add them before their blocks start.
- [ ] New Courses pages for professor and coordinator (N-89 to N-91): waiting for approval.
- [ ] Must a professor or coordinator give a reason when an exam is cancelled? Now it only asks once if they are sure.
- [ ] Weekend exceptions for course work: old questions Q47 to Q49 against P-75 (no weekend work). None built.
- [ ] Some limits only stop a request, not course work: money parts that are used up, limits for a course. To settle in the money block.
- [ ] Go for stage 1 of the build.
- [ ] Are short times outside the exam room paid? (The CTO had assumed they are not counted.)
- [ ] Student "running late" button, and giving a shift to a named person: not answered.
- [ ] Further ideas offered on 25 December and not built.
- [ ] TA contract: limit until SDSU allows more (N-63).
- [ ] Reading of the walking-time answer (N-72).
- [ ] CTO's reading that a TA fills one of the places the staffing formula asks for: not confirmed.
- [ ] From 24 December, with no later note closing them: admin and owner screens, new exam form, movement, and the list O1 to O15.
- [ ] Backups when an exam moves (N-78).
- [ ] 18 of the 95 lessons from the old code need a yes.
- [ ] Flaws the CEO saw in the first architecture: not yet named.
- [ ] Full text of the 102 A to L answers: not in the repository.

**Waiting for others**
- [ ] SDSU: the TA contract rule and the payroll rounding.
- [ ] SDSU or university: ratings and surveys stay off until the university agrees.

## From comparing the old rules, 28 December

Each question is asked when its block comes up. **Until it is answered, the old rule counts.**

- [ ] After an exam's shifts have opened to students (10 days before), may the professor still move or cancel it, as the new design allows until check-in opens, or only the coordinator, as P-74 says? (R-ACC-015, block 15)
- [ ] Should a new exam still pre-fill date, time, room and length from the class meeting, when the mockup only offers fixed defaults and "Start from" an earlier exam? (R-EXM-008, block 8)
- [ ] Does a professor still get 15 minutes to correct a short-notice exam alone after posting it, since neither the actions nor the mockup has this? (R-EXM-012, block 15)
- [ ] After an exam opens, must a professor ask the coordinator to move or cancel it (as the mockup shows), or may they do it directly until check-in opens (as actions.js and the core tests allow)? (R-EXM-014, block 15)
- [ ] Does cancelling an exam still need a reason from a fixed list, since neither the new action nor the mockup asks for one? (R-EXM-028, block 15)
- [ ] Do the limits of 10 rooms per exam, 20 extra people and 200 blocked times per worker stay, when the new design only limits exam length to 24 hours? (R-EXM-029, block 7, 8)
- [ ] Is an exam "short notice" when posted inside the 10-day opening window, or only when less than 7 days ahead as the mockup shows? (R-EXM-034, block 8)
- [ ] Do the limits for a one-off blocked time (at most 14 days, must end in the future) stay, since the new design names none? (R-CLM-031, block 7)
- [ ] Does the limit of 10 claim attempts per person in 10 seconds stay, since the new design names no rate limit? (R-CLM-035, block 9)
- [ ] Can an exam still be cancelled after check-in has opened (Q37 says what people worked then stays, but the core test refuses the cancel)? (R-EXM-037, block 15)
- [ ] Must the coordinator still decide an attendance dispute within 14 days, since the new request list closes it at 21 days and names no 14-day deadline? (R-CHK-021, block 14)
- [ ] Is there still a daily limit on how many spot holds (requests above 20 hours) one person can start, since the new design has none? (R-CLM-026, block 14)
- [ ] If a shift approved above 20 hours is later dropped or moved, do the grading hours taken off for it come back to the person automatically? (R-HRS-049, block 14)
- [ ] May a coordinator's yes take off or move grading that belongs to another department, or only grading of the exam's own department? (R-HRS-050, block 14)
- [ ] Does the university or department switch that turns over-20 requests on or off still exist, voiding open requests with Legal's words when switched off? (R-HRS-055, R-HRS-064, R-HRS-066, block 14)
- [ ] May one person have more than one over-20 request waiting in the same week, and does a waiting request count toward their shift limits and time clashes? (R-HRS-057, block 14)
- [ ] Should a person still get only one over-20 request per exam after it was withdrawn, declined or expired? (R-HRS-063, block 14)
- [ ] Is an hours export still stored as a private file behind a short-lived link, or downloaded straight to the device and not stored? (R-HRS-017, block 16)
- [ ] How is a code checked for a scan that waited on the phone without signal, when codes older than 70 seconds are rejected? (R-CHK-007, block 10)
- [ ] Does the limit of 5 check-in attempts a minute stay, since the new design names no limit on guessing a code? (R-CHK-008, block 10)
- [ ] Does the 2-minute hold that keeps an urgent shift for a worker while they answer a waiting survey still exist? (R-SRV-011, R-SRV-012, R-SRV-013, R-SRV-014, R-SRV-015, R-SRV-017, R-SRV-036, block 21)
- [ ] With surveys on, can a worker still dispute a rating and the coordinator resolve it (the new design has no action or request kind for this)? (R-SRV-027, R-SRV-028, block 21)
- [ ] Does every phone alert also go by email, or do some (for example New open exams) go to the phone only, as the mockup labels show? (R-NOT-001, block 6)
- [ ] Should assigned workers still get reminders 24 hours and 2 hours before an exam, and the professor one 24 hours before? (R-NOT-007, block 6, 8)
- [ ] Does the 280-character limit stay for every free text, or may messages have 400 and notes 300 characters as in the final mockup? (R-PRV-021, block 3, 17)
- [ ] Should icons still come from Lucide, or be the mockup's own drawn icons? (R-UX-021, block 4)
- [ ] Are the 240x320 flip phone and TV layouts still required, since the new mockup and P-77 list neither? (R-UX-027, block 4, 24)
- [ ] Is the 240x320 flip-phone size still required, since the new mockup's smallest screens are larger? (R-UX-029, block 24)
- [ ] Is a TV layout with D-pad navigation still required, since the new mockup and P-77 have none? (R-UX-035, block 24)
- [ ] Is the TV layout with a 5% edge margin still required, since the new mockup and P-77 have no TV? (R-UX-036, block 24)
- [ ] Must the check-in code still fit a 240 px screen, or is the smallest size now the mockup's? (R-UX-038, block 10)
- [ ] Can each person set their own quiet hours as the mockup shows, or are quiet hours for open-shift alerts set once per university for everyone, as the old rule says? (R-NOT-022, block 6)
- [ ] Is the copy-for-timesheet note with its helper line still wanted on My shifts and My hours, since no new screen shows it? (R-UX-048, block 10)
- [ ] Does the "Draft - not for use with real data" banner stay while legal texts are drafts, since the new mockup and plan do not mention it? (R-UX-051, block 4, 23)
- [ ] Must every time still carry the zone abbreviation with a second line for other zones (T-66), or is the mockup's "campus time" note enough? (R-UX-052, block 4, 24)
- [ ] Is the Firebase App Check token still sent with every server call, since the new design never mentions it? (R-UX-054, block 3, 10)
- [ ] With sign-in by email link the app reloads, so may the asked-for page be kept on the device until sign-in finishes? (R-UX-056, block 5)
- [ ] Does the once-every-10-minutes limit on "Download my records" stay, since the new export action names no limit? (R-UX-057, block 19)
- [ ] Is there still a "summary is ready" notice to the coordinator for each period part, or only the optional Sunday weekly summary email shown in the mockup? (R-RPT-006, block 16, 6)
- [ ] Is a CSV export still stored as a private file behind a 15-minute link and deleted after 24 hours, or downloaded straight to the device and not stored? (R-RPT-007, block 16)
- [ ] Should the timesheet note show the scheduled start and end times with Legal's line to punch the times actually worked, or the day and counted time as the new mockup does? (R-RPT-008, R-RPT-009, block 10, 16)
- [ ] Does the trial without a signed data agreement still run only in the test place and never in the real one, as P-65 says, although block 25 prepares "the real place on Google" for the trial? (R-PRV-032, block 25)
- [ ] Is a missing check-in still an automatic no-show that drops the minutes at close (P-52), or only after the professor or coordinator confirms absence (the new checkin.absent action)? (R-CHK-033, block 10)
- [ ] May a professor now confirm someone absent (checkin.absent allows it), although the old rule says a host can never create a no-show? (R-CHK-034, block 10, 14)
- [ ] Should a walk-in who is in that class or over 20 hours be refused, or accepted and flagged as the new core test does, and does the 5-name, 10-search limit stay? (R-CHK-038, block 14)
- [ ] Which shift states does the new design keep (the old eight, including "unconfirmed"), since features.js, actions.js and the tests name no lifecycle? (R-EXM-041, block 9, 10)

## Gaps in the design, found the same day

The CTO closes these before the block starts.

- [ ] Block 14: when a request above 20 hours is declined, the held spot must go to the next person at once. Today only "time is over" does that.
- [ ] Block 14: the coordinator's request screen in the mockup shows the person's hours in all departments. T-60 allows only the own department and whether the shift fits.
- [ ] Block 15: after an exam has opened, P-74 and the mockup let only the coordinator move or cancel it. The action allows the professor too.
- [ ] Block 10: two decisions disagree on a missing check-in: P-52 (automatic) and the newer "someone confirms it".
- [ ] Block 13: accepting a class list must also save who teaches the class.
- [ ] Block 19: there is no action to extend a job or open it again.
- [ ] Block 19: leaving Quarters as a university needs a second yes from Quarters.
- [ ] Block 3: limits on repeated tries (10 claims in 10 seconds, 5 codes a minute) are not in the design yet. They stay.
- [ ] N-115 photo check: legal review of the notice text, and a way for people who cannot or do not want to use the camera.
- [ ] N-112 class schedule: the public report has no final exam dates. Who provides them, and in which format?
- [ ] N-112 class schedule: who may upload it, one coordinator or the university once for all departments?
- [ ] N-118 access to another department: does the first coordinator also need to agree?
- [ ] N-122 grader: which job titles at the university count as grader, and do they have other hour rules?
- [ ] Architecture page and block plan do not include N-97 to N-127 yet. Update both before the blocks concerned start.
- [x] Same job twice: a student declared a job, later that department starts using Quarters. Proposal with the CEO (29 Dec): both count until the student confirms that it is one job, then the department's entry replaces the declared one. Decided 29 Dec: N-133.
- [x] Work page: first choose the course, then the task. Decided 29 Dec: N-134, N-135.
- [x] Who uploads the final exam schedule of the university? Decided 29 Dec: N-142. Students see final exam times under My classes.
- [ ] Do the contract hours of a teaching assistant count toward the same 20-hour limit at SDSU? Until we know, they count.
