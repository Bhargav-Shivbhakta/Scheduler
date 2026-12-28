# Quarters workflow review • December 18–21, 2026

## Start here • December 21 owner approval

1. [Complete target architecture, four controls and data flows](architecture.md)
2. [Screen inventory and role walkthroughs](screen-inventory.md)
3. [Semester audit, expanded A–L decisions and test limitations](semester-audit.md)

**Decision order.** The December 21 owner approval below supersedes conflicting pending labels in the historical notes. The expanded A–L questionnaire in the semester audit supersedes the earlier compact questionnaire. Product design review is next. Existing specifications, implementation and release hold remain unchanged.

| Decision | Approved starting point | Department setting |
|---|---|---|
| A4 exam extension | Authorized professor previews conflict, relief and extra cost before confirmation. Protect academic commitments and retain actual time. | Configure authorized roles, timing, approval and relief within university policy. |
| B6 workload adjustment | Only unfinished work may move. Worker consent and professor plus coordinator approval by 48 hours before exam. Revalidate both weeks. | Configure the decision cutoff, escalation and hold duration. Never move worked hours. |
| C10 grading | Weekly per section, nearest whole hour of (enrollment + 15) / 15. Optional explicit pooling. Miscellaneous duties included. | Configure formula, rounding, period, grouping and allocation shares. |
| F1 backup sizing | One backup per three required proctors rounded up. Later use historical probabilities for recommendations. | Configure ratio, scope, risk target and data sufficiency, subject to eligibility and policy. |

## Earlier review record

Owner decisions from the December 18–20 design discussion, compiled by Codex. Review baseline [8664ce6](https://github.com/Bhargav-Shivbhakta/Scheduler/tree/8664ce6297f34d01b1abddc063281cdcc2b9410e). This is a decision record for mockup planning. It leaves the product specification, rules, mockups, code and release hold unchanged.

## How to resume without repeating questions

1. Read this record, [the handoff](../../HANDOFF.md), [decision register](../decisions/README.md), [product spec](../product/plan-and-spec.md), [feature details](../product/feature-details.md), [system maps](../design/2026-12-17-system-maps.md) and [design inventory](../design/README.md). Check the latest applicable decision, including amendments. P numbers refer to repository decisions. Q numbers refer to conversation questions.
2. **Baseline** means an existing documented rule. **Agreed** means owner direction for the revised design. **Open** and **proposal** carry no authorization. A mockup or code path can lag a decision. Never silently promote an example, a suggested default or a bare option letter into policy.
3. Check dependencies across roles, hours, eligibility, approvals, notifications and funding before asking. For this audit, consolidate outstanding decisions in one pass, problems first, with an exception-only reply option. Record answers against stable topics and retire superseded suggestions. Keep the decision record and mockups aligned when revisions are authorized.
4. P-80 remains in effect. Finish proctoring, regular grading, emergency grading and cross-workflow checks, then review complete role/device mockups and maps before production. This review adds one isolated document. It does not change the canonical rules or imply implementation or legal clearance.

## Correction to the last question round

| Question | Disposition | Evidence and remaining scope |
|---|---|---|
| 51 • Voluntary proctoring | Revised December 20 | No mandatory proctoring, quota or minimum share. Calculate available hours for planning. ISAs choose eligible exams first come, first served. |
| 52 • Distribution | Already decided | P-08 and discussion agree on first come, first served. Existing caps apply. Priority windows for ordinary claims were never adopted. Emergency outreach is separate. |
| 53 • Automation | Already decided in Q44–50 | Detect, explain, recommend, calculate impact, perform authorized steps, monitor and escalate. Retain approval gates and audit history. P-63 limits automatic data repairs. |
| 54 • Replacement | Revised December 20 | Voluntary advance commitments allow automatic promotion after a confirmed vacancy. Fall back to P-11/P-60 for remaining gaps. See backup policy below. |
| 55 • Withdrawal | Already decided | P-72/73 and the ISA design govern. The proposed 72/48-hour cancellation ladder was never adopted. Do not confuse it with the unfilled-slot alerts or professor removal deadline. |

### Voluntary work and semester capacity • December 20

The owner withdrew the earlier participation requirement. Zero proctoring is allowed. Do not penalize someone, reduce grading eligibility or rank them lower for declining offers. Accepted shifts retain the normal attendance and withdrawal rules.

Estimate staffing by exam, sitting, room, seating arrangement, enrollment and duration, including overlapping finals and authorized TA coverage. Reforecast with add/drop and schedule changes. Use demand, eligible availability, funded appointment hours and budget to recommend capacity for the term. Ten hours is an example. The period, exact formula and whether this limits grading, proctoring or combined ISA work still need confirmation. Show shortages instead of creating compulsory shifts.

## Examination planning and responsibility

- **Agreed • declarations.** Professor records the assessment plan per class, including online exams, and explicitly declares no exams where applicable. Online records remain under the professor and class without staffing notifications. Keep a reason for changes, remind about missing registrations, surface discrepancies throughout the term and require end-of-term reconciliation. Department report includes unresolved discrepancies and exams run without ISA support.
- **Agreed • budget control.** Coordinator manages requirements and accounts for available course TAs. Professors can request increases. Reductions also need a reason and departmental approval, superseding the earlier reason-only idea. Support a configurable limited professor nomination for large classes. One nominee and enrollment thresholds were discussed. Do not hard-code 75 or 111 or silently bypass general claims. Keep controlled professor feedback and coordinator oversight against favoritism.
- **Q40–43 • one professor, three sections.** Three regular midterms at different class times are three independent sittings. Also support multiple sections together in one room, a shared sitting split across rooms, and one section split across different sittings. Keep a shared assessment with explicit participating sections, group headcounts, times, rooms, supervisors, staffing, attendance and hours. No student exam roster is needed for headcounts. Simultaneous exams need distinct available staff. A common time alone does not merge courses.
- **Q42 C.** One primary professor manages the common exam. Participating professors can see it and manage their assigned rooms. The coordinator oversees it. Default midterms to usual class locations with authorized edits. Prefer official final dates and rooms when available.
- **Q41 • dedicated staffing settings.** Department controls thresholds, tolerances and adjustments through and beyond 500 students. Latest direction is one ISA per 35 through 140, then one per additional 50. Q56 C limits configurable tolerance to the first four tiers only. Individual exams can override the department tolerance. Six for 300–350 was an earlier suggestion, inconsistent with rounding every started block up. P-12's old tiers are still in the spec. Show headcount and cost changes before applying a policy.
- **Baseline • P-74.** Post at any time. Lock and open claims together, by default 10 days out. A short-notice posting opens immediately. After lock, admin controls moves and cancellations. Preserve notices and reconfirmation or release where appropriate. P-39 separately restricts professor removal of individual assignees and requires a permitted reason. Do not use performance or ratings to remove a proctor.

## Claims, coverage and incidents

- **Baseline • P-08/09/25.** Check active appointment, roster, department access, course enrollment, conflicts, enabled gates, live vacancy and workload at claim time. Defaults are one shift per day and three claims per week. Transactional claims protect the final slot. Offer alternatives to someone who loses a race. An over-20 claim is held for a reason and coordinator review of actual capacity. Approval does not raise the work limit.
- **Baseline • P-10/11/60/72/73.** At least 24 hours before start, allow a drop. Apply the revised backup path below before reopening an unfilled position. Under 24 hours require a reason and coordinator decision. Keep the original assignment until approved. A voluntary drop bars reclaiming that exam. Exam changes, cancellations and roster removal are releases, not voluntary drops. Alert eligible staff at 72, 48 and 24 hours if unfilled, including professor and coordinator at 24. Under 24 hours urgent staffing alerts cannot be muted.
- **Q36/38/50 • supervisor missing or shortage.** Provide a missing-supervisor emergency action with two warnings before activation. Contact the course TA or seek faculty substitutes through the platform, including faculty broadcasts. Permit a request for two extra departmental ISAs without premium compensation. Explicit room authority remains open if neither faculty nor TA attends. Do not silently grant an ISA approval rights.
- **Escalation.** Recheck eligibility, broadcast in stages, invite eligible volunteers, check qualified TAs, authorized campus workers and coordinator placement, suggest permitted adjustments, compute hiring costs, prepare temporary postings and route approvals. Monitor until covered. A coordinator placement must respect voluntary acceptance and conflicts. Avoid duplicate assignments during concurrent responses.
- **Q37 • cancellation after arrival.** Preserve attendance and work evidence, mark cancellation, notify affected staff, release only unused commitments and apply the institution's configured employment/compensation policy. Provide a dedicated policy entry area. No universal guaranteed payment amount was selected.
- **Q39 • newly discovered academic conflict.** Require concrete evidence for late changes. Apply the 48-hour restriction to ordinary last-minute changes, surface genuine new conflicts for review and replacement, and preserve an audit trail. Keep this separate from a personal busy block and the P-73 drop rule.
- **P-59 • walk-in.** Host verifies identity in person and records an active substitute. Coordinator approval within 24 hours controls transfer of credit. Preserve an audit history and avoid automatically marking the original worker absent.

## Attendance, sign-off and integrity

- **Baseline • P-47/56/57.** Each ISA has a personal QR and six-digit PIN rotating every 60 seconds. Check-in opens 15 minutes before and closes 10 minutes after start, bounded by exam end, with one 10-minute extension. Keep the manual attendance fallback. If check-in never ran, do not mass-mark no-shows. Keep minutes pending attendance confirmation. P-52 removes confirmed no-show minutes and restores them on correction.
- **Wrong QR • checked against source December 20.** The [scanner](../../apps/web/src/screens/scan-text.ts) rejects a different exam. For the same exam, [server check-in](../../engines/attendance/check-in.ts) validates the code for the signed-in worker's own assignment. A different worker's mismatched code gives CODE_INVALID without changing attendance. See [R-CHK-006 test](../../engines/attendance/check-in.test.ts). Existing check-ins return the original record. Account verification alone does not establish physical presence. Carry the same identity validation into the proposed checkout flow.
- **Agreed • checkout.** Add checkout QR and derive elapsed time from attendance records. No second manual proctor punch in Quarters. Show raw duration, rounded duration, adjustment, reason and status. CS rounds up to the next 10-minute increment, leaving exact multiples unchanged. 70 stays 70, 71 becomes 80. Preserve raw timestamps. Rounding interval and planning buffers are department settings. A 15-minute example does not replace the later explicit 10-minute CS choice.
- **Professor present.** Normal checkout automatically approves the calculated hours. Show the result immediately. Professor may add minutes with a substantive mandatory reason. ISAs can query discrepancies. P-59 substitute approval and exception reviews remain distinct.
- **Delegated TA.** Explicitly delegate exam duties, including attendance, through the platform. Professor retains visibility and final approval. Display posted but unapproved soft hours to the ISA, send repeated notifications and email reminders, and keep pending hours visible to planning. Never count them twice.
- **Q35 C • missing scan.** ISA or professor can initiate a correction for a missed check-in or checkout, including network, device or battery failure. Show provisional scheduled hours, remind, escalate and flag recurring exceptions. Do not invent a scan time. Protect against duplicate scans and retries.
- **Flags.** Department-configurable review of frequency, cumulative added minutes, repeated professor–ISA patterns, comparable proctors and repeated attendance exceptions. Show evidence and context to the coordinator. A flag warrants review, without automatic punishment. Preserve P-30's default-off score and survey controls and dispute protections.
- **Visibility.** Large, high-contrast professor and ISA navigation, headings, attendance state and actions. Put the selected ISA name prominently above the code. Check switching people, long names, countdowns, zoom, themes, phone, tablet, desktop, foldable and landscape layouts (P-77/78).

## People, availability and data

- **Onboarding.** Coordinator adds or imports ISA/TA, course, appointment and access details. Require completion of personal profile, current photo each semester (also professors), mobile for operational contact, courses and sections, class times, known personal exams, other campus jobs and applicable qualifications. Automatically activate complete verified profiles. Route conflicts, discrepancies and unverified qualifications for coordinator review. Do not represent self-declared data as independently verified.
- **Data channels.** Allow personal/manual entry now, coordinator entry and authorized CSV/XLSX imports, document extraction, secure file exchange, APIs, scheduled or event-driven updates and eventual SDSU integration. University manages integrations, department controls its sources, professors their course information and workers their own details. No ISA syllabus collection. Ask workers to enter missing personal exam times. Keep provenance and flag conflicts on sync. Preserve P-76 limited, audited profile views and access history. Do not expose personal phone numbers in public listings.
- **Academic protection.** Block enrolled-course grading and proctoring, own exams and class conflicts. Allow updates after add/drop and throughout term. Enforce a 15-minute separation before and after class. Check shift preparation and closing windows, other commitments and existing jobs. Recheck after enrollment or exam changes. Missing exam information is uncertainty, never proof of availability.
- **TA versus ISA.** TA responsibilities are contractual. Do not convert them into hourly ISA punches. A TA may separately hold an authorized ISA appointment, including temporary work. Account for campus-wide commitments. A 16-hour TA commitment against a 20-hour limit leaves at most four ISA hours with authorization. Track actual grading participation separately from appointment labels when determining proctoring eligibility.
- **Q47–49 • calendar.** Dedicated role-aware calendar for classes, personal exams, shifts, availability, deadlines, official finals, closures and holidays. Weekends and national/university holidays marked off by default. Allow official weekend finals where permitted. Q48 SDSU design default A allows professor authorization for exceptions within university policy. Other departments can require additional review. Keep closures distinct. Q49 C permits recurring and one-off unavailable slots without personal justification. Existing assignments use the release or substitution flow. No penalty just for being unavailable.
- **Access • December 20 revision.** Keep P-68 temporary access limits and P-76 profile protections. The new design closes portal access on the last appointment's effective end. This revises P-71's 30-day records-only window. Existing rules and code are unchanged.

### University identity settings and time-limited access

- **Owner decision.** Each university selects one institutional account or linked student and employee accounts. SDSU defaults to both linked addresses for student employees. Single-account schools should never require a fictitious second address. A second address must not create another employee, duplicate hours or an extra cap. Use the same profile for ISA and TA appointments across departments and subsequent terms.
- **Proposed identity flow.** Match verified identities to a university-provided stable, opaque person reference where available. Keep raw student IDs and personnel numbers out of the mockup and roster imports under T-41. Where linkage is unavailable or disputed, route to authorized identity review without granting a duplicate account. Do not merge by similar names or unverified typed addresses.
- **Access lifecycle.** Access follows active authorized appointments. Disable ended roles and departmental permissions at their effective end. If another appointment remains, keep only its permissions. At the last end, deny portal access through either address, including existing sessions and calendar feeds. A still-active student mailbox does not extend access. Do not depend on the university deactivating an email account. Preserve internal records under retention policy. Rehire requires a new authorized appointment linked to the existing profile.
- **Outstanding dependency.** [T2-014](../tasks/T2-014-access-windows.md), R-ACC-038 and T-82 currently permit limited records and disputes after expiry. Design a separate verified records and correction request route for former workers, and reconcile this before implementation. Do not silently drop pending disputes.
- **First mockup review.** Compare new visual directions using sign-in, both email states, duplicate review, the combined ISA/TA home, active appointments and end dates, access ended and rehire. Review role navigation, readability and desktop/mobile layouts before expanding to every screen. Keep the current canvas and production code untouched.

### Campus appointments and TA duties • December 20

- **Agreed.** Make the worker profile portable across SDSU. Keep each department's hiring decision, job, authorized access and individual cap attached to the relevant appointment. A CS hire does not automatically authorize work for another department. Reconcile commitments across campus without duplicate worker records. Retain scoped P-76 access and university boundaries.
- **Proposed cap example.** A separate Math appointment uses its own allocation and the same campus-wide remaining capacity. Confirm whether CS hours can ever be shared. Do not assume a new appointment resets the university limit.
- **Agreed TA tab.** Show weekly contract hours, duties performed and time accounted for by duty. For an eight-hour weekly contract, let the TA account for all eight hours. Professor verifies the weekly record. If the TA has not filled it out, notify the professor. Keep this contractual duty record separate from ISA punches and payroll. Do not create a second hourly charge or free contracted capacity from a missing report.
- **Proposed mockup.** Allow grouped entries with actual duration, a running total and an explanation for a variance. Show the professor missing, pending, returned and verified records. The deadline, reminder timing and review exceptions remain open.

## Grading, recruitment and funding

- **P-75 + revised workflow.** Track grading directly for an existing assigned grader without public reposting of every assessment. Log date, time and covered work. Show allocated, reported, pending, approved and disputed hours separately. Professor verifies. Coordinator sees summaries, repeated variances and favoritism indicators. Keep a question, response and escalation path. Preserve reported work and the separate official HR record.
- **Weekly review.** Keep weekly ISA submission and professor review. The previous Sunday target and P-75 timing must be reconciled with the payroll calendar. Accept late entries and immediately route them to the professor. See the December 20 revision below.
- **Hiring.** Allow initial and midterm or remaining-semester opportunities, defined hours and date range, professor-supplied course information for duties covering assignments, projects and exams, and outreach by platform email. Allow an additional grader where authorized. Preserve P-38 human selection and HR boundaries. Regular recurring work and emergency extra grading have separate workflows. P-75 emergency posts require prior coordinator approval, then eligible first-come booking. Detailed regular and emergency grading reviews remain pending.
- **Q44 C.** One department budget with configurable grading, proctoring, temporary employment and contingency allocations. Automate calculations, monitoring, forecasts and transfers within delegated authority. Show the downstream cost and availability impact of each scheduling change before commitment.
- **Q45 C.** Plan backwards from post-final grading and finals, then other mandatory work and contingency. Protect reserves. Hold unaffordable requests, show feasible partial amounts and permitted alternatives, escalate the gap. Preserve work already performed. A 50-hour request with only 30 flexible hours leaves 20 needing review.
- **Q46 C.** Department sets minimum emergency reserve. Recommend changes from historical consumption and uncertainty. Five percent was illustrative. Keep hard limits deterministic. Use predictions for workload, enrollment changes, shortages and scenario comparisons.
- **Forecasting.** Prefer official section assignments and common-final overrides, then class-time grids. When exact times are unknown, reserve estimated workload and model peak overlap provisionally. Track room and supervisor confirmation independently. Recompute after add/drop, posted changes, staffing changes, actual attendance and approvals. Check dollars, weekly capacity and simultaneous eligible people separately. Move each obligation through forecast, reservation, assignment, reported and approved states without duplication. Do not bill a contracted TA again as an ISA.
- **Validation.** Re-run the [Spring 2027 analysis](../data/spring-2027-enrollment-analysis.md) against revised tiers before using it as a CS forecast. Its combined data and prior assumptions are historical. [SDSU Spring 2027](https://registrar.sdsu.edu/calendars/finals/spring-2027) places CS 160 and 480 in the same Saturday period. Test weekend exceptions and concurrent shortages together.

## Communication and confidential reporting

- **Controlled two-way messaging.** Coordinator broadcasts and individual messages to department professors, TAs and ISAs with email delivery. Staff can contact coordinators and assigned professors. Professors can contact assigned staff. No ISA-to-ISA direct messages. Broadcasts support private replies to sender, disabled replies or acknowledgement required.
- **Exam channel.** Include assigned staff, delegated TA and professor even when absent. Coordinator can review ordinary operational messages in Quarters. Archive read-only 48 hours after the exam. Apply university retention and dispute holds. Keep files in email for the text-only design direction. Five-minute edits, withdrawal and audit-history details were suggested and need policy review before enabling.
- **Protected reports.** Give ISAs a separate issue path, including workload or unsafe staffing concerns. Reporter can hide it from the professor and select an appropriate escalation recipient, including chair or university when a coordinator is implicated. Exclude implicated recipients from normal review and email copies. Confidentiality and anonymity differ. Do not assume anonymous reporting was approved. Preserve P-26 restrictions on student-identifying incident content.

## Design gaps to carry forward

| Existing reference | Revised design or discrepancy |
|---|---|
| P-03 | Original release excluded chat. Controlled messaging is a scope addition. |
| P-06 and [feature CI-22](../product/feature-details.md) | Scheduled buffer and half-hour credit versus actual QR checkout and CS 10-minute rounding. Use separate planned and worked values. |
| P-12 | New staffing formula, TA coverage and delegation replace assumptions in the design review only. |
| P-72/73 and [ISA mockup](../design/README.md) | [Drop rule](../../engines/rules/drop.ts) can return success with a late flag. [Booking release](../../engines/booking/release.ts) can release with that flag. Verify the full approval path before calling it implemented. |
| P-75 | Sunday review deadline, soft-hour handling and ordinary hiring extensions affect both opportunity eligibility and spending. |
| P-76 and [architecture](../architecture/system-design-pack.md) | Contact, employment, integration and reporting features require role-specific visibility and access review. |
| P-80 | No production changes. Review maps and all roles, including professor, ISA/TA, coordinator, university admin and platform owner. |

## Q56–60 • decisions and open cases

| ID | Status | Decision or open issue |
|---|---|---|
| Q56 | C accepted | Use a configurable department tolerance with an exam-specific override. Apply tolerance only to the first four capacities (35, 70, 105, 140). With the example tolerance of 15, the next ISA is required at 50, 85, 120 and 155 respectively. From five ISAs onward use the original capacities of 190, 240, 290 and so on without tolerance. Thus 155–190 needs five and 191–240 needs six. With tolerance disabled, add the next ISA only when capacity is exceeded. Preview room staffing and budget changes. Route professor requests that increase or reduce staffing through existing coordinator approval, with a reason for reductions. |
| Q57 | Corrected example | For a tolerance of 15, rooms with 71 and 69 students each require two ISAs, four total. Calculate each room separately and preview the budget impact. |
| Q58 | Who has authority when two extra ISAs attend without faculty or TA? | Require a named authorized supervisor before a room is marked ready. Escalate immediately if missing. |
| Q59 | Reframed December 20 | Campus-wide ISA and TA profiles with department-specific appointments and individual limits. There is no contribution requirement to transfer. Cross-department funding and cap scope need confirmation. |
| Q60 | If a lock setting changes from 10 to 14 days with an exam 12 days away, should it open immediately? | Keep the previously announced opening for exams that would lock immediately, unless the coordinator explicitly confirms early release. P-74 identifies this as a proposed default. |

## Pre-design review • December 20, 2026

Static review of [7eeccb4](https://github.com/Bhargav-Shivbhakta/Scheduler/tree/7eeccb456ec813de92b93a59caa01e630572fe16). The following are review findings and proposed acceptance scenarios. No runtime tests were performed in this review. The examples are design inputs, not deployment approvals.

### Titles and authority

Use a campus title catalogue. Keep the title, department, term, funding, workload method and scope of permitted tasks on the appointment. A person can have several appointments. Select one for each work record. A delegated permission should have a specific exam, room, duration and delegator. A job title alone must never authorize approving one's own work.

- [SDSU Graduate Studies](https://grad.sdsu.edu/current-students/graduate-student-employment) and [SDSU Provost](https://provost.sdsu.edu/academic-affairs/academic-labor-relations/uaw-faq) distinguish Teaching Associate, Graduate Assistant and Instructional Student Assistant. Keep Student Assistant separate from instructional assignments. See also [SDSU HR](https://hr.sdsu.edu/pay-and-information/student-employees).
- [SDSU graduate handbook](https://grad.sdsu.edu/current-students/mastersgrad-student-handbook-01sept2023.pdf) describes a second employee email for student academic employees. The two-address default is the project setting. Do not apply it to every institution or every type of staff.
- [UC San Diego](https://www.grad.ucsd.edu/financial/employment/opportunities/job-bulletin/index.html) lists Teaching Assistant, Reader, Tutor, Associate and Graduate Student Researcher. Titles can be recorded without granting exam, grading or hiring permissions.

### Cases to show before approving the main flows

| Case | Failure mode | Proposed behavior to prototype |
|---|---|---|
| One person, two addresses | [Roster identity](../../engines/identity/people.ts) creates a person on a missing email-index entry. A second address can split the [university ledger](../tasks/T2-006-hours-ledger-engine.md). | Import both addresses in either order. Resolve to one verified person before capacity checks. Show linkage pending if evidence is incomplete. Preserve existing access only. Route ambiguous and legacy duplicates to reviewed reconciliation with history. |
| First hire, expired work email or rehire | Requiring the old mailbox to link a new one can trap a legitimate worker. | Allow an authorized university verification path outside the expired account. An unverified new address cannot grant or restore access. |
| Last appointment ends mid-dispute | P-71 and R-ACC-038 conflict with the revised immediate portal closure. | Preserve case and deadlines. Provide an independently verified external case contact and receipt. If another department is active, remove only the ended scope. |
| Same person holds TA and ISA roles | A delegated supervisor could verify their own time or bill contracted duties twice. | Show the appointment funding each duty. Prevent overlapping duplicate credit. Route own verification to a different authorized reviewer. Capture disputed work even if flagged. |
| Late release while coordinator is absent | [Drop evaluation](../../engines/rules/drop.ts) and [booking release](../../engines/booking/release.ts) can release with a late flag. P-73 calls for approval. | Show pending, replacement search, backup reviewer and decision. Keep one confirmed assignee until authorized release. A reported emergency must surface as a coverage risk immediately. |
| Urgent shift near the cap | [Request timing](../../engines/booking/overcap/timing.ts) requires at least an hour before the 24-hour cutoff. A worker needing an exception cannot request it 24 h 59 min before start. | Explain ineligibility and seek eligible volunteers now. Do not display a request button that cannot work. Never bypass a hard limit. |
| Professor unavailable or conflicted | Delegated checkout, TA verification or a grading dispute waits indefinitely. An implicated coordinator cannot be the only escalation destination. | Show owner, due time, alternate reviewer and status to the worker. Keep the original evidence. Escalate to an independent authorized reviewer without exposing a confidential complaint to its subject. |
| Sunday collision | A report filed at 11:58 pm leaves one minute before Sunday 11:59 pm approval. P-75 allows three days. | Separate submission cutoff, review deadline and fallback. Distinguish late review from missing work. Preserve pending capacity once across the week boundary. |
| No supervisor or exam overrun | Staffing headcount can be sufficient with no authority to start, or an extension can overlap a worker's class. | Separate room readiness from headcount. Show replacement and escalation actions, preserve attendance, protect the worker's academic buffer and record actual time. |
| Two departments claim the same capacity | Simultaneous offers, stale enrollment or a change in a room can invalidate a previously feasible shift. | Recheck campus, department, appointment and budget limits together at confirmation. Show an alternative on conflict. Forecast, held, pending and approved amounts must replace one another for the same work. |

Before production, test concurrency, stale imports, access revocation, retry safety, offline attendance corrections and audit history. Do not infer that a scenario passed from a mockup. Open policy items include Q58 and Q60–67 except where superseded below. Reuse the existing decisions where applicable.

## December 20 • approval, time reporting and backup coverage

Owner requested resolution of workflow conflicts before design. Keep mockups and production on hold. This is a design record only.

### Approved governance • Q68–72

- Q68. Universities define employment classifications and assign permitted capabilities.
- Q69. A department may override only settings the university has delegated.
- Q70. Coordinators may appoint audited temporary backups with explicit scope and expiry.
- Q71. One profile can switch between roles. Recheck authorization for each action. Never combine permissions to approve one's own work.
- Q72. Every approval has a configurable escalation deadline and an independent fallback. An expired or conflicted reviewer must be skipped. Track visited reviewers, prevent circular reassignment and surface an unresolved case to the institution's authorized queue if the chain is exhausted. Escalation alone never means approval.

### Weekly ISA review and payroll close

**Agreed.** ISAs submit weekly and professors review weekly. A missed submission can be entered later. Label it late, retain work date and entry timestamp, and immediately request professor review. No automatic approval. Finish reconciliation for each official payroll period. Weekly review remains due even when final reconciliation is later.

**SDSU reference.** [Student time entry](https://hr.sdsu.edu/pay-and-information/student-time-labor), [TLSS FAQ](https://hr.sdsu.edu/pay-and-information/student-time-labor-faq) and [student payroll calendar](https://hr.sdsu.edu/pay-and-information/student-payroll-calendar). Daily official entry is independent of weekly review. The university's authorized approver has a separate monthly deadline. Load actual calendar rows by institution, appointment type and year. Do not derive work dates from payday. The 2026 November period includes December 1. December begins December 2. Distinguish dated calendar exceptions from generic first-day guidance and surface inconsistent deadlines to payroll administration. Do not extrapolate future dates.

**Recommended safeguards.**

1. Assign each work segment to its original week and payroll period in campus time. A week can span pay periods. A shift crossing a boundary is split for allocation without rounding twice. Keep one source entry and versioned changes. Match potential duplicate QR and manual entries before adding new hours.
2. When a payroll deadline precedes weekly close, trigger an early partial review and reminders. Route unresolved records to the authorized coordinator before cutoff. Never make timely official reporting wait for Quarters sign-off. The professor and formal payroll approver may differ.
3. Retain previously approved amounts. Review a late addition or correction separately, preserve reported amounts and count the change once. Reconcile against existing allocations and holds. Recalculate the affected week, flag excess and review future commitments without erasing worked time.
4. For closed payroll, immediately notify the department payroll contact in parallel with professor review. Track the required external late or adjusted time card through confirmation. Do not imply that a Quarters action submitted it. Maintain the verified external route after access ends.
5. Acceptance checks include a Sunday 11:58 pm entry, payroll closing midweek, a partial dispute, professor unavailable, expired coordinator delegation, prior-period amendment, a retry, an already-filed official timesheet and an expired employee account.

### Voluntary, binding backup commitments • revises Q54

**Agreed.** Each person can hold at most two extra proctoring commitments. Before joining, explicitly agree that a valid promotion after a drop is binding without another acceptance. A reserve must remain within applicable workload limits. Proposed interpretation is two simultaneously active backups across the university, independent of the number of departments. No per-exam maximum has been chosen.

**Recommended workflow.**

1. On joining, show the exam, room, start, end, arrival time, activation cutoff, withdrawal terms and effect on remaining capacity. Require explicit consent for that version. No duplicate backup or confirmed-plus-backup for the same sitting. Use first eligible volunteer order per sitting and compatible room.
2. Check and reserve time and capacity on joining, including both possible promotions, buffered conflicts, personal exams and classes, active appointment at shift time, course restrictions, existing work, campus and department limits and daily/weekly caps. Preserve voluntary participation. Show potential coverage separately from confirmed staff and time worked. Budget once for the funded seat, accounting for rate differences and any institution-required standby costs. Standby compensation and availability terms require institutional review before enabling.
3. A pending late-drop request is not a vacancy. After authorized release, recheck eligibility, version and deadline. In one transaction transfer the vacant seat to one eligible backup, convert that person's reservation to a confirmed assignment and update the ledger once. A duplicate event must not promote someone else. Serialize competing claims, drops and simultaneous promotions. Do not let a public claim take the same seat.
4. Notify the promoted worker, host and coordinator immediately by app and email. Acknowledgement confirms receipt only. Escalate delivery failure without double assignment. If no eligible backup qualifies or the activation cutoff has passed, invoke urgent coverage and seek explicit acceptance. Continue required urgent alerts for actual vacancies.
5. Release unused holds on expiry, cancellation, authorized withdrawal or loss of eligibility. Reconfirm materially changed duties before binding the worker to a new time or location. Do not silently remove a confirmed assignment. Record actual attendance independently.
6. Test two simultaneous vacancies, duplicate delivery, the same worker on two lists, three backup attempts across departments, eligibility changing just before promotion, offline notification, an exam moved into a class and a last-minute drop. A simple independent arithmetic check considered 1,344 combinations of workload, two durations, overlap and event order/retry. Of these, 512 met example capacity and overlap conditions and preserved booked plus held hours on promotion. This is not a test of the repository, database concurrency or notification delivery.

### Decisions still needed before design

- Q73. Weekly submission and review cutoff relative to earlier official deadlines.
- Q74. Two active backups per person. The separate per-exam maximum remains open.
- Q75. Minimum notice for binding activation and emergency offers after it.
- Q76. Withdrawal deadline for an unactivated backup and treatment of emergencies.
- Q77. Handling missing acknowledgement after automatic assignment without double booking.

## December 20 • daily timestamps and switching from backup to confirmed work

### Agreed direction

- For manually reported ISA work, log the duration and work date on the day worked. Timestamp each action. A first entry on a later day is marked late even if weekly submission is still open. Immediately route late entries for professor verification. Track repeated lateness and notify the professor and department coordinator. Exact thresholds and notification sequence remain open. Keep the weekly and payroll review cycles separate. QR proctoring still records attendance automatically.
- Maximum two active backup commitments per person. Block overlaps between backups, confirmed shifts, classes, personal exams and other unavailable time. Check buffers and capacity even when fewer than two backups are held.
- A person with two backups seeking a confirmed shift must choose one backup to release even if the new shift does not overlap. If a backup conflicts, the conflicting one must be released. Show the reason, eligible releases and a combined release-and-claim action in the opportunity screen. Do not require a separate trip to My Shifts. Never silently remove a commitment.

### Proposed safeguards for review

- Store the original work date, initial server receipt, entry versions, weekly submission and reviewer events separately. Classify by campus local date. An edit keeps the original timestamp. A new work entry cannot inherit an earlier timestamp from a blank draft. Retain evidence of offline attempts and route disputed timestamps for review. Avoid counting technical retries, split entries or a single late day multiple times. No automatic discipline or lost hours.
- Apply [R-CLM-025](../rules/rules.yaml) using each appointment's buffer. At 15 minutes, class-to-exam separation is 15 minutes and exam-to-exam separation is 30 minutes. Avoid adding the same buffer twice. The default one-shift daily and three-claim weekly limits still apply to potential activations. A same-day replacement is possible if the released hold was the only obstacle.
- Evaluate the post-switch schedule first. Show all blockers, including a second overlapping backup, a hard limit or a confirmed assignment. Under restricted withdrawal, route to approval without promising the new seat. If the change is allowed, commit the release, new claim and ledger updates together. On an unavailable seat, stale consent, promotion racing the release or failed revalidation, preserve all valid commitments and show current state. Send notices after commit only. An already activated backup follows confirmed-shift rules.
- Exercise zero, one and two backup cases, exactly-at-buffer and one-minute-short boundaries, two invalidated backups, a claimed last seat, simultaneous activation, duplicate taps, approval pending, and a campus midnight boundary before production. This document does not implement these changes.

## December 20 • Q78–82 and requests from a record

### Owner decisions • all five C options accepted

- **Q78.** Keep the original ISA grading entry and a timestamped history of every revision. Require a reason for edits after the workday. Flag repeated unusual changes for human review. Blank drafts do not establish submission time. Professors can open a normally collapsed Changed view. After approval, the ISA requests a correction instead of overwriting verified time. Provide a Request action on relevant records for questions and corrections.
- **Q79.** Monitor late reporting over a rolling 30 days and retain semester history. Department sets thresholds. At the escalation threshold notify both the professor and coordinator. A late entry already goes to the professor for immediate review. Do not automatically discipline.
- **Q80.** First successful transaction wins when backup promotion races a switch. Recheck the second action against committed state and explain the outcome. Once promoted, the normal confirmed withdrawal rules apply.
- **Q81.** Show all conflicting backup commitments. Allow one combined release of both and claim when all releases are permitted. If any step fails, apply none of the proposed switch. Preserve concurrent changes already committed by others.
- **Q82.** Monitor repeated backup withdrawals in context. Distinguish legitimate switches and scheduling changes from repeated short-notice withdrawals. Escalate patterns for human review without automatic penalties.

### Request behavior • supporting safeguards, subject to the Q83–87 decisions below

1. A Request action opens in the context of the entry, assignment or appointment. Show the record, recipient, who can see the response and any deadline before submission. Keep a My requests history. A question creates no change in credited hours. An edit requires a proposed value and reason. Route attendance disputes through [T2-016](../tasks/T2-016-attendance-changes.md) and grading responses through [P-75](../product/plan-and-spec.md). Keep confidential reports separate from ordinary questions, professor history and email previews.
2. In professor review, keep the Changed filter and history collapsed until requested. Show a visible pending count and before/after comparison for decisions. Include original and revised duration, work date, change timestamp, actor, reason, verification and status. A requested change is not a verified change. Allow workers to see their own history.
3. Bind approval to the exact version viewed. If an ISA edits while the professor reviews, reject stale approval and show the difference. If approval commits first, preserve the attempted edit as a proposed correction for the ISA to submit. Do not silently overwrite either action. Deduplicate retries. Allow one active correction per entry, with independently tracked questions. Do not reset escalation deadlines on every reply.
4. Keep approved hours unchanged until the correction is accepted. For 3 approved hours changed to 5, account for the additional 2 only once against the original week. Check existing grading allocations before reserving any incremental capacity. Do not release capacity from a proposed decrease early. Apply only the accepted change once, including after retries. Keep evidence of actual reported work even if a cap is exceeded. Do not mark a correction late solely because an on-time entry was edited.
5. Return a question for clarification or give a reason for refusal and a route to independent review. Keep undisputed work moving. For a closed period, notify the departmental payroll contact in parallel, track external resolution separately, and preserve an access-independent route for former workers. Never equate internal approval with payroll processing.
6. Review scenarios include competing edits, duplicate taps, unauthorized role switches, an absent reviewer, a complaint against the normal reviewer, expiry during a dispute, retroactive overlap and a work-date change between payroll periods. Preserve any earlier filing timestamp when redirecting a request. Do not let a generic question silently replace a formal dispute.

### Q83–87 • all C approved December 20

- Q83. Contextual Request buttons plus one My Requests tracking center. Protected cases stay restricted.
- Q84. Direct edits before weekly submission retain timestamp history and after-day reasons. A submitted but unapproved report requires a documented amendment and professor notification. An approved record requires a formal correction request.
- Q85. Revise the same request, keep all proposals and evidence, notify the reviewer, and retain the first submission and escalation deadline.
- Q86. Give a reason for a counterproposal. Preserve the undisputed portion. Allow acceptance or independent escalation for the difference only. Never count the same adjustment twice.
- Q87. Warn about dispute deadlines, provide explicit one-click escalation, and retain the original inquiry timestamp for review. A question alone does not file a formal dispute or guarantee an extension.

## Consolidated audit • December 20, 2026

Design and production remain paused. This pass consolidates the 50 discussion cases, other open choices and [feature review](../product/feature-details.md) into one decision sheet. Read the findings before the proposed defaults. E numbers below are discussion scenarios, not confirmed bugs. No change to canonical policy, deployment or runtime verification is implied.

### Problems and checks

| Area | Problem and result to verify |
|---|---|
| Identity and term changes · E01, E02, E08, E19, E41, E44 | Two addresses can split a workload. Test single/dual accounts, lost mailbox, rehire, stale roster reactivation, role end during a shift, and pending disputes after the last appointment. Check eligibility through the full duty and preserve a verified route outside the portal. |
| Authority and privacy · E03, E04, E06, E42, E46, E48, E50 | A supervisor may also be a worker or complaint subject. Exclude affected reviewers, prevent reassignment loops, keep sensitive details out of email and ordinary history. No automatic permission from a role label. No premature credit release. |
| Room coverage · E07, E09–E12 | A full roster may lack an authorized supervisor or materials. Confirm section, sitting and room independently. Test last-minute relocation, enrollment changes, online conversion and overrun into class. Retain work evidence even on cancellation. |
| Capacity · E05, E13, E14, E22, E27–E30 | Check actual overlaps and appointment limits together across units. Two backups can consume all capacity. Unreported TA work cannot create new availability. Check overnight boundaries, daylight saving, overlapping contracts and late corrections. |
| Backup and withdrawal · E21, E23–E26, E31–E35 | Validate buffered conflicts and both possible activations. A pending withdrawal is no vacancy. Simultaneous release, activation and public claim must produce one assignee. No loss of holds on failed switches. P-73 conflicts with the current direct release path. P-40 can close ordinary over-cap requests before the urgent window. |
| Attendance and communication · E16, E25, E34, E49 | Test wrong worker, wrong room, duplicate scan, offline check-in/out, missing host, partial attendance, mistaken manual confirmation, stale notifications, shared devices and retry after network loss. Keep PIN/manual fallback and never silently invent presence. |
| Regular grading and TA work · E13, E35, E36, E42, E47 | An allocation can be counted twice or released before review. A draft can hide late entry. Distinguish contract duties from hourly entries. Recheck approval against the viewed version. |
| Emergency grading | Reposting partially completed work can duplicate assignments, student material access or pay. Check replacement qualification, budget, remaining scope, deadlines and no eligible candidate. Preserve recorded work. |
| Corrections and payroll · E14, E36–E45, E47–E49 | Calendar months (P-51) and official periods may differ. P-75's three-day review can miss payroll. Test payroll closing midweek, changes across periods, prior filings, a partial counterproposal, retries, reviewer departure, duplicate tickets and cross-period reconciliation. |
| Funding and forecasts · E05, E17, E20, E29, E39 | Forecast, booked, pending and approved costs can double count. Test two departments racing for the last available hours or funds, changed rates, simultaneous finals and actual work exceeding the plan. A staffing forecast cannot count volunteers as confirmed. |
| Data, settings and rollover · E15, E18, E27, E28, E43 | Test stale imports, user corrections, unknown exam dates, room updates, midterm changes to lock windows, out-of-order sync events, and old-term access. Protect existing commitments from silent changes. |
| Audit and release readiness | Check department-only exports, delivery receipts, offline clocks, calendar refreshes, archived conversations, restricted holds, accessibility and expiry. Validate retention, official calendars, standby terms and authority with the institution. Integration, concurrency and device tests are still required. |

### Historical compact proposals • see the approved expanded questionnaire above

The lettered rows consolidate old questions. No new approval is assumed. An answer can approve the whole set with listed exceptions.

| Key | Proposed default |
|---|---|
| A • authority, Q58/61/62 | Require an authorized professor or TA per room by default. Allow a certified ISA lead only with explicit institutional authorization, named faculty contact and independent approval. Two extra ISAs alone never grant authority. After the two warnings, seek substitutes, escalate to coordinator then chair, preserve attendance, and leave cancellation and material access to an authorized person. Protect class buffers during overruns. |
| B • appointment caps, Q59/63/64 | Separate authorized appointments per department, single campus capacity check, charge the sponsoring department. No transfer of unused appointment hours by default. Use the semester model to recommend weekly capacity. Permit additional grading only after coverage, budget and coordinator clearance. No mandatory proctor quota. |
| C • regular grading and TA, Q65/66 | Log actual work by task, support splitting work across graders with separate scopes, and retain unused allocation until verified release. No automatic banking into next week. TA daily entries optional, weekly duty summary required. Notify professor on missed submission, verify shortfalls without fabricated hours. |
| D • emergency grading | Professor specifies remaining work, hours and due date. Require coordinator or authorized backup approval before offering to eligible, qualified workers first come. Repost only confirmed remainder, escalate uncovered work before the deadline. Do not expand course access automatically. |
| E • deadlines, Q73 | Weekly due Sunday 11:59 pm campus time, professor review within 48 hours from submission, earlier partial review for official deadlines. Keep late entry open and alert reviewer immediately. Count distinct late workdays in rolling 30 days, professor pattern alert at three and both reviewers at five. Exclude verified outages. |
| F • backup numbers, Q74 | One backup per three required proctors, rounded up per simultaneous sitting, allocated to compatible rooms. No more than two active per person campus-wide. Apply the daily/weekly limits to potential promotions. |
| G • backup timing, Q75–77 | Withdraw freely until 24 hours before start, then require coordinator review with emergency fallback. Automatically promote only with at least six hours remaining. Later openings require explicit acceptance. After 30 minutes without acknowledgement, alert coordinator and prepare cover without a second assignment. Release unused holds at the activation cutoff. |
| H • data and changes, Q60 | Preview changes before applying them. Preserve published openings and existing commitments by default. Reconfirm material changes. Use the responsible source per field, flag conflicting updates, require an availability declaration for missing personal exam data and recheck when dates arrive. Never collect ISA syllabi. |
| I • attendance, Q67 | Show selected photo, name and live result with an identity discrepancy action. Preserve PIN/manual fallback. Missing scans create provisional records for review. Retain earned time on an overrun. Do not double-round split intervals. |
| J • budgeting and emergencies | Protect finals and emergency reserves. Escalate uncovered demand to the authorized budget owner with alternatives. Permit expedited review of actual remaining capacity inside the P-40 cutoff only under explicit authority. Never exceed a hard limit or erase recorded work. |
| K • privacy and exceptions | Confidential identified reports by default, with anonymous reporting disabled unless explicitly enabled by the institution. Keep case-specific routing and off-portal recovery. Limit sensitive notices to a case reference and secure access instructions. |
| L • nominations and reporting | Disable professor preselection by default. If enabled, allow one approved nominee only when three or more ISAs are required. Include exceptions, unstaffed rooms, repeated overrides and budget variances in coordinator reports. No automated adverse action from flags. |

No questionnaire is needed for implementation tests. Open institutional dependencies and failed tests remain visible even if the proposed product defaults are accepted.
