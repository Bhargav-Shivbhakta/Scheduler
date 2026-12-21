# Quarters • December 20–21 workflow audit

**December 21 update.** All four previously open recommendations were approved as department-configurable. See [current decisions](README.md) and [architecture](architecture.md). The review below preserves the earlier audit context.

[Review log](README.md) · [Baseline 3a8b6f2](https://github.com/Bhargav-Shivbhakta/Scheduler/tree/3a8b6f20ea5fd99390297a858c8dc397640f3924). This supplement supersedes earlier proposals in the review folder only. Design and production remain on hold. The owner accepted the expanded 102-item A–L recommendations with the exceptions below. These letters refer to the expanded questionnaire, not the earlier abbreviated table.

## Decision register

| Group | Latest direction |
|---|---|
| A1–7 | A named authorized supervisor per room. Certified lead only under approved university rules. Double warning for missing host, emergency substitution and escalation, authorized cancellation. A4 extension preview approved. A5 professor team selection configurable, off initially. A6 snapshot after two weeks. A7 notify immediately, track acknowledgements and recalculate coverage on room change. |
| B1–8 | Independent approved appointments, central limits, other jobs declared, temporary hiring through institutional authorization. No compulsory proctoring. Forecast weekly availability. No automatic banking. B6 proposed urgent rescheduling below. |
| C1–10 | Optional recurring and individual tasks, scoped splits, aggregate submission counts, actual time, contextual reviews, early release only after verification and handoff with acceptance. C1 and C10 expanded below. |
| D1–6 | Weekly TA report, optional daily entry, professor verification and missed-report escalation. Keep verified utilization for next term. Prevent assignment beyond contract. Preserve facts if an incident occurs. Draft future duties from authorized materials. |
| E1–10 | Emergency posting by professor or coordinator with independent expedited approval. First eligible qualified volunteers. Divide and repost only unfinished portions. Escalate uncovered work, monitor recurring emergencies, respect weekend policy. Add an access request action. |
| F1–10 | F1 configurable ratio approved. F2 first eligible volunteer. F3 configurable promotion cutoff. F4 later offers require opt-in. F5–6 free withdrawal at least 24 hours out, then review with emergency exceptions and coordinator search of former volunteers. F7 configurable acknowledgement deadline. F8 release unused holds at cutoff. F9 potential activations count against limits. F10 zero automatic credit for merely joining, subject to standby review. |
| G1–8 | Record daily, submit Sunday 11:59 pm campus time, review in 48 hours or earlier if payroll requires. Immediately review late entries. Three distinct late days in rolling 30 notify professor, five notify both. Exclude verified outages and preserve closed-period corrections. |
| H1–8 | Configurable 5% minimum reserve, protected finals, authorized transfers and escalations, optional course budgets, limited professor views, dated rates, what-if modeling and enrollment forecasts. |
| I1–8 | Prominent photo and QR, PIN/manual fallback, controlled offline recovery, provisional checkout, repeated exception flags and audited undo. No mandatory biometrics or location tracking. |
| J1–8 | Preview imports, retain verification history, flag stale sources, recheck conflicts and preserve accepted duties during policy transitions. Semester templates. J6 class and section own academic records, with dated professor assignments excluding chat history. |
| K1–9 | Confidential identified reporting, anonymous off unless enabled, five-minute audited edits, restricted withdrawal records, text-only chat, urgent exceptions, optional acknowledgement, delivery escalation and preservation holds. |
| L1–10 | Explain automation, no automatic punishment, reversible actions where feasible, weekly and consolidated reporting, contextual semester trends, administration and operational health dashboards, policy simulation. |

## B6 and A4 • actual work versus moving future work

[SDSU Provost](https://provost.sdsu.edu/academic-affairs/academic-labor-relations/uaw-faq) distinguishes standalone TA from mixed TA and ISA limits. [CS posting](https://careers.sdsu.edu/cw/en-us/job/556841/instructional-student-assistant-pool-in-department-of-computer-science-academic-year-2627) and [time reporting](https://hr.sdsu.edu/pay-and-information/student-time-labor-faq) support checking all relevant positions and retaining real dates.

| Grading | Two shifts | Added beyond reservation | Total | Room under 20 |
|---:|---:|---:|---:|---:|
|14|4|0|18|2|
|15|4|0|19|1|
|14|5|0|19|1|
|15|5|0|20|0|
|15|5|0.5|20.5|−0.5|

Four hours means two all-inclusive shifts on separate days. Five means two two-hour exams plus 15 minutes on each side per exam. Replace elapsed reservations with actuals and only outstanding work. Never sum full allocation and its punches. Check all jobs and backups. Separate operational buffers from actual time and round once.

An authorized delay, technical pause or secure collection can affect actual checkout. A professor extending writing time is distinct from staff finishing late. Show the forecast before extending. If 11:00 end plus closing reaches 11:15 and class begins 11:30, an extension to 11:20 plus cleanup conflicts. Arrange relief before the original release, protect class attendance and record actual time. An unplanned excess triggers immediate review even inside the cutoff.

**Waiting for approval • proposed decision by T−48 hours.** Only unfinished duties can move. For five planned hours, perform four now and schedule one next week. With ten hours booked next week the transferred hour leaves nine. Never report completed work in another week. Show both week previews and urgent professor and coordinator notices. Get worker consent, professor scope confirmation and funding approval. Hold destination capacity temporarily, retain original obligations until commit and avoid duplicate expense. Expire at the earlier of hold expiry or cutoff. Revalidate both weeks, seat, appointments and budget atomically. Roll back temporary holds on rejection, expiry or race. Inside cutoff seek alternate coverage. The existing [P-40 request window](../../engines/booking/overcap/timing.ts) is different. The new default is approved and department-configurable.

## Course and employment planning

- Picker order is same section/course, professor's other active course staff, other favorites, eligible search. Show CS 150's five-hour grader before the CS 160 grader. Private stars, deduplication, readable names, availability and one nomination action. No automatic authority. Department configures team size and thresholds. Default off.
- Refresh through week two then freeze a dated planning snapshot. At tolerance 15, 84→85 triggers two→three proctors. Later verified corrections use impact review. Always recheck personal eligibility.
- Professor-provided syllabus and supplements only. Extract assessments, dates, tasks and source references. Highlight ambiguous and duplicate items. Professor selects grading, proctoring, TA duty, faculty only, online record or no support independently. Require confirmation before spending, posting or contacting. No ISA syllabus or grade data.
- User-reported estimate round((enrollment + 15)/15) equals round(enrollment/15 + 1). Public SDSU provenance unverified. Keep formula, grouping, period, rounding and caps configurable. Skip empty courses. Two sections of 75 give 12 separately or 11 pooled. At 300 students, 21 hours is a course estimate, never one automatic employee allocation. Reserve miscellaneous duties inside the total. Do not assume the extra one means miscellaneous. Count approved gradebook checks and course correspondence without storing grades or email bodies.
- Record an eight-hour TA appointment with five verified hours as a contextual three-hour variance for next semester, never automatic free ISA capacity. Block a ninth assigned hour and provide relief.
- Request course access from a task. Preview recipient, task, section, scope and expiry. Suggested message “Please grant grading access for CS 150-01, Quiz 2, limited to my assigned portion through Friday at 5 pm. Please confirm when access is active.” Track grant separately from delivery, escalate delay, revoke on handover.

## Backup math

For n confirmed proctors, choose the smallest b for which the probability of at most b vacancies by cutoff reaches 95% under independent probability p per person. Use comparable historical data and the same cutoff. Illustration only, with all backups reachable and interchangeable.

| n | Ceiling n/3 | 5% | 10% | 20% |
|---:|---:|---:|---:|---:|
|3|1|1|1|2|
|6|2|1|2|3|
|9|3|2|3|4|
|12|4|2|3|5|

Six with two backups gives 98.42% at 10% and 90.11% at 20%. Correlated cancellations, locations and late failures require stress scenarios. Use the ratio provisionally when history is sparse. Recheck room coverage and never count the same worker in simultaneous rooms.

- Configurable cutoff and acknowledgement, initially simulate six hours and 30 minutes. Preserve opt-in terms. Released backups may receive fresh voluntary requests after eligibility checks. No automatic reactivation, private reasons or duplicate assignment.
- Future extra grading can replace an eligible hold with explicit consent and atomic release. A restricted withdrawal needs review. Actual grading is always reportable. Escalate conflicts rather than silently dropping confirmed duties.
- Zero automatic earnings for list registration does not settle compensation for binding availability. [Standby guidance](https://www.dir.ca.gov/dlse/callbackandstandbytime.pdf) makes restrictions important. Use an opt-in contact list pending university review of binding terms and any required compensation.

## Messaging walkthrough and exceptions

1. Broadcast a room change to current recipients via app and email, request individual acknowledgement and allow private replies or none. Recheck recipients before retries. Delivery alone is not acknowledgement.
2. A TA delegates no further authority by sending a message. Include professor, delegated TA and assigned employees in the operational thread with scoped coordinator oversight. Prohibit ISA-to-ISA DMs.
3. Route access requests privately through the task and track expiry. Keep confidential cases outside ordinary channels. Exclude implicated reviewers and send minimal notices.
4. Replace the professor by changing the dated instructor assignment on a stable institution, term, course and section ID. Preserve class records, original signatories and unresolved actions. End former authority. Start a fresh conversation for the successor. Exclude prior chats, quotations, search results, email previews, stars, exports and chat-derived summaries. Republish current operational facts from the section. Refer context-dependent private disputes for independent handling.
5. Five-minute edit history, restricted withdrawals and linked corrections. Never promise to retract delivered email. Suppress duplicate sends per event, recipient and channel.
6. Archive group messages 48 hours after actual exam end. Active cases continue independently. Recheck membership on read and respect restricted retention holds.

## Audit disposition

Independent JavaScript model, 2,286 passed assertions. Breakdown: 2,200 staffing inputs (1–550 × tolerances 0/5/10/15), one room split, two grading checks, eight capacity checks, one rounding check, 24 deferral combinations, 12 binomial sizing checks, nine switches, one budget replacement check, 16 synthetic messaging assertions and 12 semester checks. These are counts from the in-session model, not passing product tests. No live data, messages or payroll transactions. Some routing tests use simple fixtures. The [historic aggregate](../data/spring-2027-enrollment-analysis.md) cannot establish section-level costs under revised rules.

| Existing E cases | Disposition |
|---|---|
| E01/02/08/19/41/44 | Model pass on dated memberships and rehire using a supplied person key. Gap in email-indexed import and immediate expiry versus P-71. Verify revocation and independent case access. |
| E03/04/06/46/48/50 | Model pass on simple reviewer exclusion and loop exhaustion. Require tests for role and confidential-case separation. |
| E07/09–12/15/18/27/28 | Staffing model passes. Review A4 and F1. Verify relocation, supervisor absence, stale imports and room compatibility. |
| E05/13/14/29/30/35 | Sample math passes. Verify concurrent departments, payroll boundaries, daylight saving, TA limits and actual versus reserved minutes. |
| E21–26/31–34 | Model checks selected switches and cutoffs. Existing release path conflicts with late withdrawal approval. Test real atomicity, expiry, cancellation and offline delivery. |
| E16/25/34/49 | Messaging model passes selected checks. P-03 excludes chat. Checkout also needs implementation. Test devices, offline reconciliation and retries. |
| E17/20/39/40/42/43 | Sample 12,000 less 5,000 spent, 4,000 finals and 600 reserve leaves 2,400. Hold a 2,500 request with 100 gap. P-51 calendar months miss actual period splits. |
| E36–45/47–49 | Example 3→6 request with 5 accepted leaves 1 disputed and net +2. Verify version races, duplicate submissions and prior-period corrections. |

**Role and repository impact.** Retain campus ledger, individual codes and first-come claims. ISA needs weekly capacity, switch, checkout and correction actions. TA needs contractual reporting and delegated rooms. GA and custom roles need scoped tasks. Professor needs course-owned records, planning, team search, changes, access and relief. Coordinator needs budget, staffing, reviews and history. University configures policy, calendars, permissions and retention. Owner monitors service without routine personnel access. Add stable identity links, appointment and teaching history, task versions, reservation and adjustment records, delivery receipts and restricted cases. Reconcile P-03/06/12/40/51/71/73/75 before production. Live concurrency, payroll, device, permission and integration testing remain outstanding.
