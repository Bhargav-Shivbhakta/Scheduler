# Quarters • Screen inventory

December 21, 2026 · [Architecture](architecture.md) · [Decision log](README.md) · [Audit](semester-audit.md)

**161 review items** across 11 areas. 122 proposed pages, 8 tabs, 23 dialogs and 8 distinct exceptional states. These are stable review IDs, not 161 separate routes or a commitment to 122 layouts. Group related entries into reusable page templates during design. Do not multiply counts by job title, device, theme or permission. No screens were implemented by this review.

## Evidence and interpretation

- **13 Main mappings** identify a corresponding component in the [worker router](../../apps/web/src/app/routes.tsx) at [56fdc52](https://github.com/Bhargav-Shivbhakta/Scheduler/tree/56fdc52ed77a1f94acea153b14fcb00fe9ef4b04). OpenExams serves both list and deep link. A mapping does not certify all described behaviors.
- **9 T3 mappings** point to relevant workstreams in the [handoff](../../HANDOFF.md). T3-002 and T3-003 are paused. These are design cross-references, not verified branch coverage.
- **139 Plan entries** need a design review. This label includes partial sketches, shared UI, routes outside the checked worker router, server-only behavior and new scope. It is not a count of missing features. Check the [existing canvas](../design/README.md) and [feature register](../product/feature-details.md) before replacing anything.

## Index

| Area | Pages | Tabs | Dialogs | States | Total |
|---|---:|---:|---:|---:|---:|
| [Access and identity](#s-access-and-identity) | 8 | 0 | 1 | 3 | 12 |
| [Employee planning](#w-employee-planning) | 10 | 1 | 2 | 1 | 14 |
| [Proctoring](#x-proctoring) | 8 | 1 | 6 | 2 | 17 |
| [Grading and TA duties](#g-grading-and-ta-duties) | 7 | 0 | 4 | 1 | 12 |
| [Communication and cases](#m-communication-and-cases) | 9 | 1 | 3 | 0 | 13 |
| [Professor planning](#p-professor-planning) | 15 | 2 | 2 | 0 | 19 |
| [Exam operations](#h-exam-operations) | 12 | 1 | 3 | 1 | 17 |
| [Department operations](#d-department-operations) | 22 | 2 | 1 | 0 | 25 |
| [Funding and reports](#f-funding-and-reports) | 9 | 0 | 1 | 0 | 10 |
| [Institution administration](#u-institution-administration) | 15 | 0 | 0 | 0 | 15 |
| [Platform operations](#o-platform-operations) | 7 | 0 | 0 | 0 | 7 |
| **Total** | **122** | **8** | **23** | **8** | **161** |

## Cross-cutting acceptance criteria

Every data view needs loading, empty, stale, partial and failure states. Every write needs an accessible confirmation, duplicate protection, server revalidation, conflict recovery and success receipt. Explain consequential denials without exposing another person's records. Preserve drafts on connection loss, subject to privacy limits. Verify an authorized destination on every deep link and clear previous role state after switching.

Test keyboard, screen readers, focus return, zoom, contrast in both themes, long names and readable tabs on phone, tablet, desktop, flip, fold and dual-screen layouts. Check the 16 existing ISA device targets. Keep selected identities, exam room and irreversible actions conspicuous. Never rely on color alone. Keep operational messages separate from protected channels. Gate surveys and scoring by institutional authorization. Include permission-denied and expiry states even if not enumerated separately.

## S Access and identity

All roles · Identity

| ID | Form | Screen or action | What the user needs to do | Reference |
|---|---|---|---|---|
| S01 | Page | University sign-in | Choose school and use institutional sign-in. No self-registration. | Plan |
| S02 | State | Wrong account or no appointment | Switch accounts or request review without revealing a roster. | Plan |
| S03 | Page | Verification and notices | Complete required second factor and acknowledge current notices. | Plan |
| S04 | Page | Link campus identities | Use one or two verified addresses according to school policy. | Plan |
| S05 | State | Identity review pending | Track duplicate linkage and recover a lost work mailbox. | Plan |
| S06 | Page | Profile completion | Enter contact and appointment details. Require a current semester photo. | Plan |
| S07 | Dialog | Role and department switch | Select one authorized context. Clear cached data from the prior role. | Plan |
| S08 | Page | Profile and access history | Review dated memberships, viewers and renewal requirements. | Plan |
| S09 | State | Access ended and rehire | Explain expiry and provide a verified external records contact. | Plan |
| S10 | Page | More and navigation | Reach role tools, help and sign out on shared devices. | Main · More |
| S11 | Page | Preferences and devices | Manage delivery and quiet hours within mandatory notice rules. | Main · Prefs |
| S12 | Page | Policies and legal notices | Review applicable institutional terms. | Main · LegalPage |

## W Employee planning

ISA, TA, GA and other workers · Workload

| ID | Form | Screen or action | What the user needs to do | Reference |
|---|---|---|---|---|
| W01 | Page | Employee home | See next shift, upcoming tasks, weekly capacity and actions by role. | Plan |
| W02 | Page | Appointments | Inspect job type, sponsor, dates, weekly limit and authorized tasks. | Plan |
| W03 | Page | Campus workload | Declare other jobs and review verified or conflicting commitments. | Plan |
| W04 | Page | Courses and personal exams | Enter section meetings and exams, indicate unknown dates and update after add/drop. | Plan |
| W05 | Dialog | Enrollment confirmation | Confirm eligibility and report changes before claiming. | Main · ConfirmEnrolment |
| W06 | Page | Availability | Create recurring unavailable blocks and resolve existing commitments. | Main · Busy |
| W07 | Page | Calendar | Day, week, month, term, closure and buffer views. Manage calendar feed. | Main · Calendar |
| W08 | Page | Hours and capacity | Separate worked, soft, booked, reserved, allocated and available across weeks. | Main · Hours |
| W09 | Tab | Weekly projection | Inspect concurrent department caps, grading remainder and expiring holds. | Plan |
| W10 | Dialog | Two-week adjustment | Review unfinished tasks, deadlines, approvals and both weeks together. | Plan |
| W11 | State | Pending workload approval | See hold expiry, request owner, withdrawal and alternatives. | Plan |
| W12 | Page | My records | See own summaries, corrections and exports while authorized. | Main · MyRecords |
| W13 | Page | Job opportunities | Filter regular, temporary and emergency roles by term and eligibility. | Plan |
| W14 | Page | Application detail | See criteria, submit materials and track human selection and onboarding. | Plan |

## X Proctoring

ISA and authorized workers · Exams

| ID | Form | Screen or action | What the user needs to do | Reference |
|---|---|---|---|---|
| X01 | Page | Open examinations | Filter opportunities and see current openings and urgent alternatives. | Main · OpenExams |
| X02 | Page | Exam detail | Inspect section, room, supervisor, arrival and expected release. | Main · OpenExams |
| X03 | Dialog | Confirm claim | Check conflicts, workload caps and course eligibility at submit. | Plan |
| X04 | State | Claim blocked or taken | Explain the constraint and offer alternatives or eligible review. | Plan |
| X05 | Page | My shifts | Separate upcoming, held, backup, cancelled and past commitments. | Main · MySlots |
| X06 | Page | Change notice | See old and new room or time. Acknowledge, reconfirm or release. | Main · ChangeNotice |
| X07 | Dialog | Drop or ask to drop | Enforce the 24-hour rule, reason and no-reclaim warning. | Plan |
| X08 | Tab | Backup list | See two active commitments, position, limits and expiration. | Plan |
| X09 | Dialog | Backup commitment | Agree to activation conditions, compensation terms and cutoff. | Plan |
| X10 | Dialog | Release and switch | Preview one or two releases with the new shift or grading task. | Plan |
| X11 | State | Backup activated | Acknowledge receipt and show room, arrival, support and superseded holds. | Plan |
| X12 | Page | Personal check-in | Scan assigned QR or use six-digit PIN. Handle wrong exam and fallback. | Main · CheckIn |
| X13 | Page | Checkout and sign-off | Scan end QR. Show raw time, rounding, additions and approval owner. | Plan |
| X14 | Dialog | Report missing supervisor | Warn twice before sending an urgent coverage incident. | Plan |
| X15 | Dialog | Request relief | Report a class conflict or unexpected overtime with protected release time. | Plan |
| X16 | Page | Attendance record | Review timestamps, missing scans and correction status. | Plan |
| X17 | Page | Feedback and score | Review optional surveys and own score disputes only when enabled. | Plan |

## G Grading and TA duties

ISA, TA, GA and other authorized workers · Duties

| ID | Form | Screen or action | What the user needs to do | Reference |
|---|---|---|---|---|
| G01 | Page | Grading dashboard | Review allocations, assigned scope, deadlines and remaining work. | Plan |
| G02 | Page | Grading task | Accept scope, start, log progress and return the ungraded portion. | Plan |
| G03 | Dialog | Daily work entry | Log work date, duration, task or miscellaneous duty and aggregate quantity. | Plan |
| G04 | State | Late entry or capacity warning | Preserve actual work and route late or excess hours immediately. | Plan |
| G05 | Page | Weekly submission | Review versions, submit, see payroll exceptions and late-report status. | Plan |
| G06 | Dialog | Amend or correct | Edit a draft, amend submitted work or request a post-approval correction. | Plan |
| G07 | Page | Correction comparison | Compare previous and requested time and accept or contest a partial decision. | Plan |
| G08 | Page | Emergency grading board | Claim qualified portions of approved urgent work before expiry. | Plan |
| G09 | Dialog | Request course access | Preview scoped request, recipient, expiry and access status. | Plan |
| G10 | Page | TA duties | See contractual hours, upcoming responsibilities and documented time. | Plan |
| G11 | Dialog | TA activity | Add grouped activities and report an unexpected overrun independently. | Plan |
| G12 | Page | TA weekly report | Explain variance and submit for verification without creating an ISA punch. | Plan |

## M Communication and cases

All authorized roles · Messaging

| ID | Form | Screen or action | What the user needs to do | Reference |
|---|---|---|---|---|
| M01 | Page | Notification center | Filter notices by urgency and follow secure deep links. | Plan |
| M02 | Page | Conversations | See only authorized operational contacts and current memberships. | Plan |
| M03 | Page | Exam thread | Include assigned staff, supervisor and professor. Enforce message boundaries. | Plan |
| M04 | Tab | Archived conversations | Read allowed history after 48 hours subject to role and retention. | Plan |
| M05 | Dialog | Direct message | Restrict recipients by assignment. Prohibit ISA-to-ISA DMs. | Plan |
| M06 | Dialog | Edit or withdraw message | Apply five-minute edit window and preserve authorized revisions. | Plan |
| M07 | Page | Broadcast composer | Choose scope, reply mode, priority, acknowledgement and email preview. | Plan |
| M08 | Page | Delivery and responses | Inspect failed deliveries, unanswered notices and private replies. | Plan |
| M09 | Dialog | Request from record | Prefill record, recipients, visibility, deadline and question or amendment. | Plan |
| M10 | Page | My requests | Track due dates, assigned reviewer, escalation and unresolved items. | Plan |
| M11 | Page | Request detail | View history, respond, revise, accept a partial decision or escalate. | Plan |
| M12 | Page | Protected reporting | Select independent recipient, confidentiality and permitted identity options. | Plan |
| M13 | Page | Restricted case | Review sensitive evidence, exclusions, resolution and authorized holds. | Plan |

## P Professor planning

Professor and permitted delegates · Course planning

| ID | Form | Screen or action | What the user needs to do | Reference |
|---|---|---|---|---|
| P01 | Page | Professor home | See upcoming rooms, live actions and approvals by deadline. | T3-002 |
| P02 | Page | My courses | Select term, course, section and teaching assignment. | Plan |
| P03 | Page | Section workspace | Review team, course records, planned examinations, duties and allocations. | Plan |
| P04 | Tab | Assessment declaration | Register online and no-exam cases and explain plan changes. | Plan |
| P05 | Page | Smart course planning | Upload professor materials, manually create plans or reuse a template. | Plan |
| P06 | Page | Extraction review | Inspect source references, uncertain dates, conflicts and duplicate items. | Plan |
| P07 | Page | Semester assignment plan | Choose which activities need ISA, TA, proctoring or faculty-only support. | Plan |
| P08 | Page | Course workload preview | Compare separate and pooled hours, miscellaneous share and authorized cost. | Plan |
| P09 | Page | Course team | Rank current course, other assigned staff, favorites and eligible search. | Plan |
| P10 | Dialog | Nomination request | Check nomination settings, record reason and route for approval. | Plan |
| P11 | Page | Job posting | Prepare initial or midterm recruitment with scope, dates and criteria. | Plan |
| P12 | Page | Grading assignments | Manage recurring work, individual tasks and completion by scope. | Plan |
| P13 | Dialog | Split or transfer task | Preserve completed units, request acceptance and release unused work. | Plan |
| P14 | Page | Emergency grading request | Specify ungraded scope, needed hours, due date and access. | Plan |
| P15 | Page | Assign TA duties | Schedule future activities within contract and check cumulative time. | Plan |
| P16 | Page | Weekly approvals | Review grading, TA reports and delegated checkout by deadline. | Plan |
| P17 | Tab | Changed entries | Open collapsed history of original, revised and flagged entries. | Plan |
| P18 | Page | Review and decision | Approve current version, request clarification or propose a reasoned change. | Plan |
| P19 | Page | End-of-term reconciliation | Confirm course activity and explain outstanding discrepancies. | Plan |

## H Exam operations

Professor, delegated TA and authorized supervisors · Exams

| ID | Form | Screen or action | What the user needs to do | Reference |
|---|---|---|---|---|
| H01 | Page | Exam editor | Enter assessment, format, sections, date, source and change reason. | T3-002 |
| H02 | Page | Sittings and groups | Set independent, combined, multi-room or staggered sessions. | Plan |
| H03 | Page | Room plan | Distribute headcounts, identify supervisors and compare room alternatives. | Plan |
| H04 | Page | Staffing preview | Review tolerance, course TA coverage, backup demand and budget effects. | Plan |
| H05 | Dialog | Staffing exception | Request increases, reductions or tolerance changes with justification. | Plan |
| H06 | Page | Delegate and find substitute | Invite a TA or faculty member and track scope, acceptance and expiry. | Plan |
| H07 | Page | Exam roster | See confirmed staff, pending changes and room readiness. | T3-002 |
| H08 | Dialog | Move or cancel | Show lock status, authorization, notices and already-worked time. | Plan |
| H09 | Page | Live exam control | Track room coverage, attendance, milestones and emergency actions. | T3-002 |
| H10 | Page | Personal code display | Show large photo and name, PIN, QR, timer and next worker. | T3-002 |
| H11 | Dialog | Manual attendance or walk-in | Verify identity, record fallback and request substitute confirmation. | Plan |
| H12 | State | Offline attendance recovery | Identify provisional records, duplicate scans and sync failures. | Plan |
| H13 | Page | Extension preview | Compare new end, conflicts, relief and incremental cost before confirming. | Plan |
| H14 | Page | Emergency supervision | Seek authorized coverage, preserve waiting time and escalate a missing host. | Plan |
| H15 | Page | Live checkout | Present end code, review elapsed time and explain additional minutes. | Plan |
| H16 | Page | Exam closeout | Resolve missing scans, confirm actual end and start chat archive timer. | Plan |
| H17 | Tab | Optional supervisor feedback | Apply university gate and show only allowed questions. | Plan |

## D Department operations

Coordinator and authorized backup · Department

| ID | Form | Screen or action | What the user needs to do | Reference |
|---|---|---|---|---|
| D01 | Page | Department home | Prioritize staffing, approval deadlines, budget exposure and incidents. | T3-003 |
| D02 | Page | Semester setup | Select calendar, staffing rules, authorized budgets and prior template. | Plan |
| D03 | Page | Roster and schedule import | Choose source, map columns and reject prohibited data. | Plan |
| D04 | Page | Import preview and reconciliation | Compare duplicates, removals and conflicts before applying. | Plan |
| D05 | Page | Department staff | Filter current and expiring appointments and temporary access. | T3-003 |
| D06 | Page | Worker detail | Inspect allowed records, capacity, profile discrepancies and access audit. | Plan |
| D07 | Page | Appointment editor | Set role, rate, dates, weekly cap, funding and verified authorization. | Plan |
| D08 | Page | Recruitment management | Approve posting, shortlist, interview and record authorized selection. | Plan |
| D09 | Page | Course and section registry | Resolve missing faculty, combined offerings and ownership. | Plan |
| D10 | Dialog | Replace professor | Preview record transfer, permission end and fresh conversations. | Plan |
| D11 | Page | Enrollment census | Compare provisional to frozen counts and review later exceptions. | Plan |
| D12 | Page | Coverage calendar | See concurrent exams by room and qualified coverage by time. | Plan |
| D13 | Page | Shortage resolution | Evaluate interventions, cost, faculty, TA and temporary recruitment. | Plan |
| D14 | Page | Backup operations | Review active queue, former volunteers, acknowledgements and vacancies. | Plan |
| D15 | Page | Approval queue | Sort by urgency and expire holds without silent reassignment. | T3-003 |
| D16 | Page | Capacity decision | Check original and destination weeks, seat, reason and funding. | Plan |
| D17 | Page | Exam exceptions | Handle locked changes, reductions, removals and urgent replacements. | Plan |
| D18 | Page | Attendance verification | Resolve walk-ins, missing host, disputed times and late additions. | Plan |
| D19 | Page | Workload and grading review | Compare allocations, actual hours, TA variance and recurring emergencies. | Plan |
| D20 | Page | Investigation queue | Review transparent flags in context, separately from protected reports. | Plan |
| D21 | Page | Department policy editor | Edit only permitted overrides and see inherited defaults. | Plan |
| D22 | Tab | Staffing and backup settings | Set tier tolerance, ratio, risk target, invitation timers and nomination limits. | Plan |
| D23 | Tab | Grading and time settings | Set formula, census, rounding, weekly deadlines and lateness thresholds. | Plan |
| D24 | Page | Policy impact and rollout | Compare affected records, save effective date and seek exceptions. | Plan |
| D25 | Page | Temporary delegation | Set scope, expiry, conflicts and independent review chain. | Plan |

## F Funding and reports

Coordinator, scoped finance and reporting roles · Finance

| ID | Form | Screen or action | What the user needs to do | Reference |
|---|---|---|---|---|
| F01 | Page | Budget overview | Reconcile master funds, grading, proctoring, temporary and protected amounts. | Plan |
| F02 | Page | Finals-first forecast | Plan final grading, rooms, staffing peaks and remaining capacity. | Plan |
| F03 | Page | Scenario simulator | Compare enrollment, rates, staffing, reserves and timing before committing. | Plan |
| F04 | Page | Course funding | Set optional envelopes and show only relevant authorized amounts. | Plan |
| F05 | Dialog | Transfer or funding exception | Show shortfall, protected money, alternatives and approver. | Plan |
| F06 | Page | Payroll reconciliation | Compare original work weeks, submitted time and official periods. | Plan |
| F07 | Page | Corrections and external status | Track late forms, adjustments, access-independent contact and closure. | Plan |
| F08 | Page | Weekly reports | Inspect department summaries, unresolved hours and scoped CSV exports. | T3-003 |
| F09 | Page | Semester report | Review declarations, utilization, nominations, coverage and variances. | Plan |
| F10 | Page | Historical comparisons | Compare terms with context and data-quality notes. | Plan |

## U Institution administration

University administrators and designated reviewers · Institution

| ID | Form | Screen or action | What the user needs to do | Reference |
|---|---|---|---|---|
| U01 | Page | University overview | Inspect aggregate performance, departments and operational risks. | Plan |
| U02 | Page | Schools and departments | Manage units, coordinators and approved authority chains. | Plan |
| U03 | Page | Sign-in and identity policy | Configure SSO, domain, single or dual identity and recovery. | Plan |
| U04 | Page | Identity resolution | Reconcile duplicate profiles with evidence, permissions and ledger review. | Plan |
| U05 | Page | Role catalogue | Configure title, employment type, capabilities and supervision requirements. | Plan |
| U06 | Page | University policy and delegation | Set hard limits, override rights, scope and effective dates. | Plan |
| U07 | Page | Academic calendar | Manage terms, census, holidays, closures, final grids and workweeks. | Plan |
| U08 | Page | Payroll calendar | Import dated periods, deadlines, approval roles and correction channels. | Plan |
| U09 | Page | Integration settings | Configure authorized sources, sync schedules and field ownership. | Plan |
| U10 | Page | Synchronization health | Identify stale sources, exceptions, retries and fallback provenance. | Plan |
| U11 | Page | Communications and privacy | Configure channels, retention, anonymity and delivery exceptions. | Plan |
| U12 | Page | Independent escalation | Route chair or university cases outside implicated reporting chains. | Plan |
| U13 | Page | Audit and retention | Inspect access history, restricted holds, deletion and support grants. | Plan |
| U14 | Page | Institution reports | Compare approved aggregate measures and export only permitted scope. | Plan |
| U15 | Page | Policy simulation and approval | Test policy versions on synthetic or authorized history before activation. | Plan |

## O Platform operations

Platform owner and authorized support · Operations

| ID | Form | Screen or action | What the user needs to do | Reference |
|---|---|---|---|---|
| O01 | Page | Platform health | Inspect service status, failed jobs and tenant-level indicators. | Plan |
| O02 | Page | University onboarding | Provision isolated environments and first administrators. | Plan |
| O03 | Page | Trial controls | Manage trial membership, notices, access gates and purge status. | Plan |
| O04 | Page | Support authorization | Track institution-approved limited access, purpose, expiry and audit. | Plan |
| O05 | Page | Billing administration | Manage institutional entitlements and invoices outside worker budgets. | Plan |
| O06 | Page | Job monitoring and recovery | Review idempotent retries, delivery backlog and reconciliation failures. | Plan |
| O07 | Page | Release and data lifecycle | Check environment separation, retention jobs, backups and rollback readiness. | Plan |

## End-to-end walkthroughs

| Journey | Main path | Failure or alternate path |
|---|---|---|
| Hire and rehire | U03 → D03 → D07 → S04 → S06 → W02 | S05 → U04 or S09 → external recovery |
| Set policy | U06 → D21 → D22/D23 → D24 | U15 → F03 → approval or rollback |
| Plan a course | P03 → P05 → P06 → P07 → P08 → P12 | Manual plan, revised syllabus, conflicting census D11 |
| Proctor a sitting | H01 → H02 → H03 → H04 → X01 → X03 → H10 → X12 → H15 → X13 | X04, X06, X07, H11, H12 or D18 |
| Relieve an overrun | H13 → D13 → X15 → H16 | H14 → D17 → independent escalation |
| Backup switch | X08 → X10 → X03 → X05 | X11 wins race or old holds retained |
| Move unfinished work | W08 → W10 → W11 → P18 → D16 → W09 | Expiry, invalidation or urgent recruitment D13 |
| Weekly grading | G02 → G03 → G05 → P16 → P18 → F06 | G04/G06 → P17 → G07 → M11 → F07 |
| Emergency grading | P14 → D15 → G08 → G09 → G02 | D13 → D08 or reassignment P13 |
| TA duties | P15 → G10 → G11 → G12 → P16 → D19 | Contract overrun, missing report or reassignment |
| Course handover | D09 → D10 → P03 → M03 | Prior chats restricted, no inherited favorites or expired access |
| Protected complaint | M12 → M13 → U12 | Skip implicated reviewers. No ordinary inbox copies |
| Term close | P19 → F09 → U14 → S09 | Unresolved F07 stays with verified external contact |
