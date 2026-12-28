# Scheduling Platform — Plan & Spec (first use case: exam proctoring)

Dec 15, 2026 · @Bhargav

## Overview

The platform lets professors at any university post exams and lets department-approved ISAs claim in-person proctoring slots, with hours, attendance and proctoring quality tracked in one place.

**Problem.** Students use AI on homework and ISAs use AI to grade it. SDSU is proposing that exams carry about 80% of the grade (midterms 55–60%, final 20–25%) and that each ISA's 20-hour appointment splits into about 10 hours of grading and 10 of strict in-person proctoring. Doing this by hand across a department does not scale.

**Goals**

- Every in-person exam is staffed to the department's ratio, with no last-minute gaps.
- Professors spend under 2 minutes per exam; ISAs claim a slot in one tap; the department does almost nothing after the semester import.
- Proctoring hours, attendance and strictness are recorded per exam, so the department can show the policy works.

**Scale (Spring 2027, CS + CY):** 43 in-person lecture sections, 1,928 students, 78 ISA slots per exam round, roughly 540–910 ISA-hours per semester depending on the number of midterms and finals.

**Pilot:** SDSU CS and CY in one semester. SDSU is the first customer, but nothing in the product is specific to SDSU.

## Product and business model

The product is a general scheduling platform built to be the simplest and most polished in its field. Exam proctoring for university departments is its first use case; other kinds of scheduling are added later as new use-case packs on the same engines.

**Structure:** platform → universities → departments → courses, exams, professors and ISAs. Each university is a separate tenant with its own sign-in, settings and data. Each department sets its own staffing tiers, caps, hour limits, lock window and survey settings.

**What each department supplies:** its course schedule (timings and rooms), enrollment counts, and ISA roster, uploaded through standard templates. The platform never pulls data from a university's systems without that university's agreement.

**Revenue model (to be priced after the pilot)**

| Plan | Who pays | Includes |
| --- | --- | --- |
| Pilot | Free, one semester | One department, full features, setup support |
| Department | The department, per semester | All features for one department, priced by number of exam sections |
| University | The university, per year | All departments, central admin, single sign-on setup, volume discount |
| Add-ons | Optional | Integration with the larger platform, custom reports, priority support |

**Module design:** every capability lives in a self-contained engine (see Engine architecture). A use case such as proctoring is a pack of settings, rules and screens on top of those engines, so new scheduling products, and the larger platform, reuse the same engines instead of new code.

## Roles and access

Nobody can sign up on their own. Access comes only from the university's own sign-in plus an allowlist that each department controls.

| Role | Who grants access | Can do |
| --- | --- | --- |
| Platform owner | Our company | Onboard universities, billing, support, platform-wide monitoring. Cannot read a university's data except for support cases the university approves |
| University admin | Platform owner, when the university signs up | Connect the university's single sign-on, create departments, appoint department admins, see university-wide reports |
| Department admin | University admin | Import schedule and enrollment, upload the ISA roster, set staffing tiers, caps and hour limits, override locked exams, review disputes, export hours |
| Professor | Automatic, from the instructor field of the department's schedule import | Post, edit and cancel own exams until the lock, see who is proctoring, show the check-in code, fill post-exam surveys |
| ISA / TA | Department admin's roster upload | See and claim open slots, drop slots, check in, fill mandatory surveys, see own hours and Proctor Score, dispute a rating |

- One person can hold more than one role, for example a lecturer who is also an ISA in another course. Each role sees only its own screens.
- Anyone removed from the roster loses access at their next sign-in. Their claimed slots are released and reposted.
- Every admin action (override, approval, import) is written to an audit log that cannot be edited.

## Data sources and imports

Each department loads three files per semester using standard templates (CSV or Excel), with a column-mapping step so any university's export works. The department head decides the timings, rooms and enrollment counts. Each import shows a review screen listing every problem with a one-click fix, and nothing goes live until the admin confirms.

| Data | Source | Fields used |
| --- | --- | --- |
| Courses, times, rooms, instructors | [Dr. Whitney's Spring 2027 schedule planner](https://eli.sdsu.edu/schedule/spring/) (raw data file requested) | Class Nbr, subject, catalog, section, room, days, times, instructor |
| Enrollment | Department enrollment export (`Enrollments.xlsx`) | Subject, catalog, component, faculty ID, meeting pattern, times, room, total enrolled |
| ISA roster | Department Excel upload | Name, SDSU email, courses the ISA is enrolled in (to block time conflicts) |
| Exams | Professors, in the app | Date, start and end, room, in person or not, midterm or final |

**Import checks, learned from SDSU's Spring 2027 enrollment file (applied to every university)**

1. Ask for Class Nbr and Section columns. Without them, two sections of the same course (for example the two CS 480 sections) cannot be matched reliably.
2. Merge the paired lab rows (an in-person row plus an ONLINE row with the same enrollment), so students are not counted twice.
3. Only lecture components (LLC, LED, LEC) get exams. LAB and TAC rows are used only for ISA time conflicts.
4. Flag lectures with no instructor (4 in Spring 2027). The admin assigns one or marks the course as having no exams.
5. Flag large ONLINE lectures (5 in Spring 2027). The professor confirms whether exams are in person and gives a room.
6. Read faculty IDs as text, never as numbers, and map them to SDSU emails. IDs are used only for matching and never shown in the app.
7. The real header is on row 2, times are text ("09:30 AM"), and "ARR" means no fixed meeting time.

**Privacy rule:** the platform never stores student names, IDs or grades. Only head counts.

## Exam scheduling and staffing

Professors post exams whenever they like (often all of a term's midterms on day 1), and each exam locks N days before it, which is the same moment its ISA slots open. N is a department setting chosen by the department coordinator, 10 days by default (P-74; it was 7). When a coordinator changes N, exams already posted take the new time unless that would lock them at once; those keep their old lock time.

**Posting**

- Professors can post, move or cancel exams at any time up to N days before the exam (10 by default). There is no pre-semester deadline.
- The usual pattern is 3 midterms and 1 final, but any number is allowed, including a 4th midterm or no final.
- Date and time, room and length fill in from the class meeting. All of them can be edited, since finals often use a different room and time.
- An exam posted less than N days ahead locks immediately and opens its slots right away, with the note "Short notice, staffing is not guaranteed."
- After the lock, only the admin can move or cancel an exam (for example a sick professor or a campus closure). All signed-up ISAs are notified and their hours are released.
- The admin dashboard lists courses with no exams posted yet, so the department can follow up.

**Staffing tiers** (department settings, editable by the admin)

| Students | ISAs | Professor |
| --- | --- | --- |
| 1–30 | 1 | 1 |
| 31–70 | 2 | 1 |
| 71–110 | 3 | 1 |
| 111+ | 4 | 1 |

- The professor is always in the room and never takes an ISA slot.
- An exam split across rooms gets at least 1 ISA per room.
- A professor can ask for more ISAs than the tier gives, never fewer.
- Each ISA slot counts the exam length plus 15 minutes before and 15 after, rounded up to the half hour.

**Spring 2027 forecast (CS + CY):** 15 exams need 1 ISA, 21 need 2, and 7 need 3, which is 78 slots per round. One midterm round is about 179 ISA-hours and a final round about 195.

| Exams per course | ISA-hours per semester |
| --- | --- |
| 3 midterms, no final | about 540 |
| 3 midterms + final | about 730 |
| 4 midterms + final | about 910 |

The admin's forecast screen totals slots and hours per week as exams are posted and compares them with ISA capacity, so crunch weeks are visible weeks ahead.

## Claiming, alerts and drops

Slots are first come, first served during the exam's final week, with caps so the fastest ISAs cannot take everything.

**Claiming**

- N days before the exam (10 by default, set by the department), its slots open and every eligible ISA gets a push notification and an email.
- Eligible means: on the roster, no clash with their own classes or blocked times, not enrolled in that course, and no unfinished survey (see Check-in, surveys and Proctor Score).
- Caps (department settings): at most 3 claims per ISA per week and 1 shift per day.
- A Cloud Function claims each slot inside a Firestore transaction, so two people can never get the same last slot. The one who misses it is shown similar open slots straight away.

**Unfilled-slot alerts**

1. 72 hours before: urgent push and email to every eligible ISA, for example "Urgent: CS 150 Midterm, Thu 10am, GMCS 333 still needs 1 proctor."
2. 48 hours before: repeat.
3. 24 hours before: repeat, and notify the professor and the admin.

All messages come from the platform. ISAs never email each other, which keeps contact details private.

**Drops**

- 24 hours or more before the exam, an ISA can drop a claimed slot. The slot reopens instantly and every eligible ISA is alerted.
- Less than 24 hours before the exam, an ISA cannot drop: they can only ask to drop, with a reason. The department coordinator decides. The shift stays theirs, and they are still expected, until she allows the drop (P-73). An allowed request is recorded as a late drop.
- An ISA who dropped an exam can never claim any spot on that exam again (P-72). A release caused by an exam change, cancellation or roster removal is not a drop and does not block a later claim.
- The professor gets a short notice that a proctor dropped and the slot was reposted.
- A late drop counts against reliability in the Proctor Score (when the Score is switched on).

## Hours ledger and the 20-hour rule

Each ISA has a weekly ledger of allocated grading plus claimed proctoring against a 20-hour cap. A claim that would go over 20 hours becomes a request that the department coordinator approves after checking the ISA's actual timesheet, because the platform cannot see the grading hours actually worked.

| Ledger line | Example | Source |
| --- | --- | --- |
| Appointment cap | 20 h | Department setting |
| Grading allocated | 14 h | Department roster or professor |
| Proctoring claimed | 4 h | Platform (exact) |
| Remaining | 2 h | Calculated |

**Rules**

1. Up to 20 hours: no message.
2. Over 20 (allocated grading plus proctoring): the claim is held as a request, and the ISA sees, for example: "This would bring you to 22 hours this week (14 grading allocated + 8 proctoring). The limit is 20. If you are not doing all your grading hours this week, tell your coordinator why and request approval."
3. To continue, the ISA writes a short reason (for example "No grading this week") and sends the request. The slot is held for them until the coordinator decides. The department coordinator checks the ISA's actual timesheet and approves or declines; either way the ISA is notified, and the request, reason and decision are saved with timestamps. Unanswered requests expire 24 hours before the exam and the slot reopens.
4. Hard limit: proctoring alone can never go over 20 hours in a week, because the platform knows those hours exactly.
5. Every Monday morning, each ISA gets an email with their week, for example "14 grading allocated, 6 proctoring claimed."
6. The coordinator sees a list of pending over-20 requests on her own department's exams, and of ISAs whose allocated plus claimed hours in her own department alone go over 20. Hours an ISA has in other departments are never shown or used to pick who appears (decision T-60, privacy).

The platform never asks for or stores visa or immigration status. One rule applies to everyone.

## Check-in, surveys and Proctor Score

Attendance is proved with a rotating code, both sides fill a survey after every exam, and each ISA builds a Proctor Score over the semester. The survey questions will be settled separately.

**Check-in**

- Check-in runs by itself on a server-enforced window: it opens 15 minutes before the exam and closes 10 minutes after the start (never past the end). The professor can extend it once, by 10 minutes (decision P-56, T-79). While it is open the professor's exam page lists the assigned ISAs. When an ISA arrives, the professor taps their name and the page shows that ISA's own 6-digit code (and QR code), which changes every 60 seconds.
- The ISA enters or scans their own code, and the check-in is saved with a timestamp. Each code works only for that ISA, and the professor hands it out in person, so an absent ISA can never check in.
- Backup: if an ISA's phone fails, the professor taps "Mark present" next to their name.
- When the window closes, a claimed slot with no check-in is recorded as a no-show only if check-in ran (a code was shown, or the professor used Mark present). If it never ran, the exam shows "Check-in not run", nobody is recorded as missing and the minutes stay, until the professor or the coordinator confirms who was there (P-57). A no-show's minutes leave the 20-hour week and come back on correction (P-52). A Mark present can be undone for 10 seconds (P-54). A walk-in who proctored in an absent ISA's place is recorded by the professor and approved by the department coordinator (P-59). "Late" is only a record: it comes from an ISA's own code check-in after the start and is never used in any decision (P-55).

**Surveys** (questions to be decided later)

- Professor survey on each ISA's strictness and proctoring behaviour, about 60 seconds, sent right after the exam with reminders at 24 and 72 hours. Professors are never blocked for not filling it in.
- ISA survey, mandatory after every exam. Until it is done, the ISA cannot claim new slots; slots already claimed stay theirs. Reminders go out at 24 and 48 hours.
- After the semester's last exam, nothing is blocked. The ISA just gets "Feedback needed" notifications.
- A blocked ISA who taps Claim on an urgent slot gets the survey first. The slot is held for 2 minutes while they finish, then the claim goes through.

**Proctor Score**

- 70% professor ratings, with recent exams weighted more. 30% reliability, tracked automatically: on-time check-in, no-shows, late drops.
- Shown only after 3 rated exams. Every rating, check-in and drop is stored per exam, giving a semester-by-semester record.

**Fairness rules for the score**

1. ISAs can see their own score and every rating.
2. ISAs can dispute any rating, and the admin reviews it.
3. A low score leads to coaching or training first, not automatic penalties.
4. Professors cannot see other professors' ratings of an ISA.
5. There is no incident-report field in release 1: a seat number with the exam, room and date could identify a student. Surveys link to the university's own academic integrity process instead, and free-text fields say "Do not enter student names, IDs, seat numbers or grades."
6. HR and the department approve the surveys and score before launch.

## Notifications

Email is the main channel and web push is the fast one. Every message is sent by the platform and links straight to the one action it asks for.

| Event | ISAs | Professor | Admin |
| --- | --- | --- | --- |
| Slots open (7 days before) | All eligible: push + email | — | — |
| Unfilled at 72 h / 48 h | All eligible: urgent push + email | — | — |
| Unfilled at 24 h | All eligible: urgent push + email | Email | Email + dashboard |
| Slot dropped | All eligible: push + email | Short notice | Dashboard |
| Exam moved or cancelled by admin | Signed-up ISAs: push + email | Email | Audit log |
| Exam reminder | Assigned ISAs: 24 h and 2 h before | 24 h before | — |
| Survey due | Push + email, then 24 h and 48 h reminders | Email, then 24 h and 72 h reminders | Pending count on dashboard |
| Weekly hours summary | Monday email | — | — |

- Web push on iPhone only works when the app is added to the home screen, so email always goes out too.
- Each user can mute non-urgent types. Urgent staffing alerts and survey reminders cannot be muted.
- Each user gets a personal calendar feed (.ics) for Outlook or Google, updated automatically.
- No in-app inbox or chat in the first version. Notes live on the exam card.

## Security, privacy and guardrails

Only SDSU accounts on the department's allowlist get in, the server enforces every rule, and the platform stores as little personal data as it can.

**Sign-in**

- Each university signs in through its own single sign-on (SAML or OpenID Connect), set up with that university's IT. Firebase supports this after the optional Identity Platform upgrade.
- A blocking function runs at every sign-in. It rejects accounts from outside the university and any university account that is not on a department's allowlist.
- Sessions expire after inactivity. Admin accounts must use multi-factor sign-in.

**Server-side enforcement**

- Firestore security rules deny everything by default. Each role reads only what its screens show.
- Every action that changes state (claim, drop, check-in, exam edit, lock, override) runs in a Cloud Function, never in the browser.
- Claims run inside Firestore transactions, and caps, conflicts, locks and the survey gate are checked inside the same transaction.
- Check-in codes are made and checked on the server, valid for 60 seconds, and rate-limited to stop guessing.

**Privacy**

- No student names, IDs, grades or rosters, only head counts.
- Faculty IDs are used only to match professors to courses and are never displayed.
- No visa or immigration status, for anyone.
- Survey ratings are visible only to the rated ISA, the professor who wrote them, and the admin.
- Records are kept for a retention period set with the department (to be decided), then deleted.

**Keeping universities apart**

- Each university is its own Identity Platform tenant, so a sign-in from one university can never reach another's data.
- Every record carries its university and department, and the security rules check both on every read and write.
- Automated tests try to read across universities and departments before every release.

**Laws and compliance** (to be reviewed by a lawyer before the first paid contract)

| Area | What applies | What the platform does |
| --- | --- | --- |
| Student privacy (FERPA) | Records about students who are employed because of their student status are [education records](https://www.ecfr.gov/current/title-34/subtitle-A/part-99/subpart-A/section-99.3), and universities treat TA employment records this way ([example](https://registrar.tamu.edu/news-and-resources/news/friday-fun-with-ferpa,-january-12,-2024-student-employment)). ISA hours, ratings and scores are therefore FERPA records. | A data agreement with each university making us a school official under its control; data used only to run the service, never sold or used for ads or AI training; ISAs can review their records and dispute them; universities can export or delete everything |
| Accessibility (ADA Title II, Section 504) | Public universities must meet WCAG 2.1 AA; the deadline for large public universities [was extended to April 26, 2027](https://www.acquia.com/index%2ephp/blog/higher-ed-has-new-compliance-deadline-your-web-governance-ready) | WCAG 2.1 AA from day one, tested in every release; an accessibility conformance report (VPAT) for buyers |
| University procurement | Most universities ask vendors for a [HECVAT](https://educause.edu/HECVAT) security and privacy questionnaire | Complete the HECVAT before selling; aim for SOC 2 Type II once there are several customers |
| Breach notification | State laws set different notice deadlines | An incident plan that meets the strictest deadline of any state we serve |
| Employment rules | Hour limits, evaluations and unions differ by university | Hour caps, warnings, surveys and scores are all settings per university or department |
| Outside the US | Laws such as GDPR | Not offered until reviewed; data kept in a US region for now |

**Guardrails for the build**

1. No feature goes live without automated tests for its rules, including the edge cases in this document.
2. All work runs on a staging copy first, with a separate Firebase project and fake data.
3. Secrets are never committed to GitHub and live only in the deployment environment.
4. Dependencies are scanned automatically and updated monthly.
5. Daily Firestore backups, and a restore is tested once before launch.

## Design rules

Every screen does one job, the most common action is one tap away, and nobody types anything the platform already knows.

**Effort budgets**

| Task | Who | Target |
| --- | --- | --- |
| Post an exam | Professor | Under 2 minutes, 3 fields at most to change |
| Claim a slot | ISA | 1 tap from the notification |
| Check in | ISA | Under 10 seconds |
| Post-exam survey | Professor / ISA | About 60 / 30 seconds |
| Semester setup | Admin | 3 uploads plus one review screen |

**Rules**

1. The home screen shows only what needs action now: open slots, a due survey, an exam today.
2. Everything known is pre-filled (course, room, time, check-in times); people only confirm or change.
3. Warnings are plain sentences with the numbers in them, never just a red icon.
4. Mobile first for ISAs, because claiming and check-in happen on phones. Professors and the admin get the same layouts, wider.
5. Calm visual style with an Apple-style glass finish: translucent, blurred bars, sheets and floating surfaces with depth; long text, forms, tables and the check-in code stay solid. The product's own neutral brand, plus a colour theme per university (SDSU first). One type family, generous spacing, no clutter.
6. Accessible to WCAG 2.1 AA: keyboard use, screen readers, sufficient contrast, no meaning shown by colour alone.
7. Fast: the first screen loads in under 2 seconds on campus Wi-Fi, and every action confirms within 1 second.
8. Every destructive action (drop, cancel, override) asks once, says what will happen, and can be undone for 10 seconds where possible.

## Engine architecture

The platform is built from 12 independent engines. A use case such as proctoring is only settings, rules and a few screens on top of them, so the next scheduling product needs no new engine code.

*Diagram: Use cases are thin packs; the engines do the work (Engine architecture · packs, app shell, 12 engines, platform)*

Arrows point one way only: packs configure the app shell, the shell calls engines, and engines run on Firebase.

**Dependency rules**

- An engine never imports from a pack or the app shell.
- Engines talk to each other only through each engine's public interface (one `index.ts`) or through events. No reaching into another engine's files.
- Each engine owns its own data. Other engines read it only through that engine's interface.
- Proctoring words (ISA, exam, proctor) appear only in the proctoring pack. Engines use general words: organisation, resource, event, slot, participant.

**Code structure rules**

1. Files are at most 200 lines and functions at most 40 lines. Lint checks enforce this on every change, and a file that grows past the limit is split.
2. One feature per folder, with its tests next to it.
3. TypeScript in strict mode everywhere, with shared types defined once per engine.
4. Automatic formatting, no unused code, and consistent names across the codebase.
5. Engines need at least 90% test coverage, and every rule in the Rules engine is fully tested.
6. Engines are built in dependency order. No engine starts until the ones it depends on pass verification.

```
apps/web/              app shell and screens
packs/proctoring/      proctoring settings, rules and screens
engines/booking/
  index.ts             public interface only
  claim.ts
  claim.test.ts
engines/rules/ ...     one folder per engine
platform/firebase/     auth, database, functions setup
```

## Tech architecture

The app is a web app on Firebase. Code lives in GitHub, and every state change goes through Cloud Functions that check the rules before writing to Firestore.

*Diagram: Every rule runs on the server, behind SDSU sign-in (System architecture · browser to Firebase to Firestore)*

The browser never writes data directly. It calls Cloud Functions, which check identity, caps, conflicts and locks, then write to Firestore.

- Frontend (proposed): React + TypeScript, built as an installable web app (PWA) so push works on phones.
- Firestore is the database. Hosting is Firebase Hosting, not GitHub Pages, so the app and its functions deploy together.
- Identity Platform is an optional Firebase Auth upgrade that adds SAML sign-in and blocking functions. It has its own pricing, which needs checking before launch.
- Email provider to be chosen: SDSU's own mail relay if IT allows it, otherwise a transactional email service.

**Scale and speed targets**

| Measure | Target |
| --- | --- |
| Claim confirmed (95% of requests) | Under 1 second |
| First screen loads on campus Wi-Fi | Under 2 seconds |
| People claiming at once when popular slots open | 5,000 with no errors or double bookings |
| Uptime during the semester | 99.9% |
| Universities on one deployment | 100+ without code changes |

- Slots are separate records, so claims for different exams never wait on each other. Only people competing for the same exam's slots share a transaction.
- Notifications go out through a queue, in batches, so a slot opening for thousands of ISAs does not slow down the app.
- Data and the hosting cache sit in a US region close to users. More regions are added per university when needed.
- Load tests simulate a midterm week at the largest expected university before every major release.
- Monitoring tracks errors, slow requests, failed notifications and cost per university, and sends an alert when any of them goes past its limit.

## Team and verification process

Nothing reaches the CEO until someone who did not build it has checked it against this spec.

Each role runs on the cheapest model that does it well, so the strongest model is spent only where mistakes are expensive.

| Team | Lead / models | Responsible for |
| --- | --- | --- |
| Leadership | CEO: Bhargav. CTO: Claude Opus 5.5 | Product decisions, priorities, approvals (CEO); architecture, engine boundaries, task specs, technical sign-off (CTO) |
| Development | Claude Sonnet 5.5 builders; Claude Haiku 5.5 for small tasks | Building engines, packs and screens one task at a time; small refactors, formatting, docs |
| Verification | Claude Opus 5.5 for critical code, Claude Sonnet 5.5 for routine code, always a fresh session | Reviewing every task against its spec, writing tests that try to break it, approving or sending back |
| Cybersecurity | Claude Opus 5.5 | Threat model, security-rule design and review, tenant-isolation tests, dependency scanning, pre-release security audit, HECVAT answers |
| Legal and compliance | Claude Opus 5.5 drafts; a human lawyer approves | FERPA and data agreements, accessibility (VPAT), privacy policy and terms, breach plan, state-by-state checks |
| Data | Claude Sonnet 5.5; Claude Haiku 5.5 for clean-up | Data model, import templates and checks, migrations, test data, forecasts and reports |
| Design | Claude Sonnet 5.5 | Design system, screen designs, accessibility checks, keeping every screen simple and consistent |
| Documentation | Claude Sonnet 5.5; Claude Haiku 5.5 for formatting | Keeping the GitHub repo (github.com/Bhargav-Shivbhakta/Scheduler) complete enough that any AI or person can resume with no chat history: HANDOFF.md, CLAUDE.md, decision log, verification records, changelog |
| Inspection | Claude Sonnet 5.5 keeps the rules catalog; Claude Opus 5.5 inspects critical rules in a fresh session | Rule Inspector: every rule has an ID, every test is tagged with the rule it proves, CI fails if any rule is unproven, a traceability report each release, and a spot-check before every phase gate |

A human lawyer, and the university's own IT and HR, make the final call on legal, security and employment questions. The AI teams prepare the work and flag issues.

**Token rules**

- Each agent gets only its task spec and the files it touches, never the whole project history.
- Specs and decision records are the shared memory between agents, so nothing is re-explained.
- A verifier never reviews code from its own session.
- Escalate to Opus only when a Sonnet agent fails the same task twice.

**How each task moves**

1. The CTO writes a short task spec: what it does, which rules from this document it must follow, and how it is tested.
2. A build agent writes the code and tests on its own branch in GitHub.
3. Automated checks run on every change: tests, type checks, lint, security-rule tests.
4. A verifier reviews it against the spec and tries to break it, especially the edge cases.
5. Anything that fails goes back to step 2 with the verifier's notes.
6. Once it passes, it is deployed to staging and the CEO reviews it there.
7. After CEO approval it is merged and deployed to production.

**Engineering practices** (as large software companies run them)

1. **Design docs before code:** every major feature gets a short design doc that the CTO and CEO approve.
2. **Decision records:** every big technical choice is written down with the options considered and why one won.
3. **System design pack:** architecture, data model, data flow and API contracts are written before building starts, and kept up to date.
4. **Threat model:** sign-in, tenant isolation, claims and check-in are reviewed for how they could be attacked or abused.
5. **Layered tests:** unit tests, integration tests on the Firebase emulators, end-to-end tests in a real browser, security-rule tests, automated accessibility checks and load tests.
6. **Protected main branch:** no merge without passing checks and an approved review.
7. **Three environments:** local emulators, staging, production. New features are switched on per university with feature flags.
8. **Observability:** logs, metrics, error tracking and alerts, with service-level targets for speed and uptime.
9. **Incidents:** written runbooks, and a blameless write-up after every outage or data issue.
10. **Versioned data changes:** every change to the data structure ships as a tested migration that can be rolled back.

## Build phases

The build runs in six phases, and each one ends with a gate that must pass before the next starts. Dates are set once phase 0 is approved.

1. **Foundations:** system design pack (architecture, data model, data flow, API contracts), threat model, first legal review, GitHub repo with CI checks, design system.
   - Gate: CEO approves the design pack.
2. **Core engines:** Identity and tenancy, Calendar, Booking, Rules, Audit.
   - Gate: verification and security review pass, including cross-university isolation tests.
3. **Proctoring pack:** Import, Notifications, Attendance and Hours ledger engines, plus professor, ISA and admin screens.
   - Gate: a full fake semester runs on staging with no failed checks, and load tests hit the speed targets.
4. **SDSU pilot:** CS and CY for one semester, adding the Feedback and scoring and Reporting engines.
   - Gate: every in-person exam staffed, check-ins recorded, and the department wants to continue.
5. **Commercial launch:** Billing engine, HECVAT, accessibility report (VPAT), data agreement and terms, second university onboarded.
   - Gate: lawyer sign-off and a signed paying customer.
6. **Next use-case packs:** room booking, office hours, shift scheduling, and integration with the larger platform, all on the same engines.

## Open questions

- [ ] Has SDSU approved the 80% exam weighting and the 10 + 10 hour split, or is it still a proposal?
- [ ] Who is the department admin for the pilot?
- [ ] Will SDSU IT approve single sign-on for the platform?
- [ ] Can Dr. Whitney share the raw schedule data file behind the planner?
- [ ] Can the enrollment export include Class Nbr and Section?
- [ ] Do HR and labour relations need to approve the ISA duty change, the surveys and the Proctor Score?
- [ ] Survey questions for professors and ISAs (to be decided separately).
- [ ] Should the Proctor Score affect claiming (for example earlier access to slots), or stay a record only?
- [ ] How long are records kept before deletion?
- [ ] Does the 111+ tier start at 111 or 125 students?
- [ ] Product name and company structure, needed before contracts and billing.
- [ ] Pricing for the department and university plans, set after the pilot.
- [ ] Which larger platform this module plugs into, and when.
- [ ] Which lawyer reviews FERPA, the data agreement and the terms.


## Grading (P-75, decided 2026-12-17; designed, not built)

All ISAs are hired at the start of the semester. Grading in Quarters does not involve HR approval.

- **Weekly grading hours.** The department coordinator sets each ISA's grading hours per week (for example 10 h or 5 h) for a professor's course at the start of term. These count toward the 20-hour weekly limit.
- **Logging.** The ISA logs each piece of grading: the day (Monday to Friday; graders do not work Saturday or Sunday), the hours and what was covered (for example "HW 4, 30 papers"). The week's log is due by Sunday.
- **Professor review.** Within 3 days the professor signs off, asks a question, or lowers the hours with a reason. The ISA can answer a question, accept a lowered entry, or send it to the coordinator. If the professor does not review in time, or the ISA disputes, the coordinator decides.
- **Emergency grading.** Extra grading beyond an ISA's weekly hours is for emergencies only. The professor posts it (for example "Midterm 2, 4 h, by Friday"); the coordinator approves the post first; then any eligible ISA can book it, first come. An ISA can never grade, or book grading for, a course they are enrolled in.
- **The 20-hour limit** uses the weekly grading hours until hours are logged and signed off, then the logged hours.
- **Not a timesheet.** Logged hours are shown as "reported" and "signed off". The ISA also enters their hours on the HR timesheet, which is the official record. Under US labour law, hours actually worked must be paid even if not approved, so lowering hours in Quarters never decides pay. Legal and the lawyer must review this before it is built.
- **ISA profile.** Each ISA has a profile with their departments, coordinator, access dates, grading jobs, term totals, proctoring and grading history, and who looked at their record. It is visible to the ISA, their coordinator, the professors they grade for, any professor in their department, and other departments' coordinators (so they can grant access to proctor) (P-76). The fields others see, and the logging of each view, go to Legal before build.
