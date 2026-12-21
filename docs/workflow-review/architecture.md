# Quarters • Architecture before design

December 21, 2026 · [Screen inventory](screen-inventory.md) · [Decision log](README.md) · [Prior audit](semester-audit.md)

**Scope.** This is the review target for Quarters. Retain the repository's React/TypeScript/Vite PWA, Firebase boundary and twelve engine contracts. Extend them with the workflows below. The diagrams describe logical responsibilities, not new deployed microservices. No live code, schema, rules, existing mockups or canonical specs have changed.

## 1. Approved department controls

All four recommendations were accepted with configurable department settings. The defaults below start the design. Numeric variations shown as examples are not additional approvals. The university controls which fields departments can change. Use the earlier applicable institutional deadline whenever it is stricter.

| Control | Starting behavior | Department can configure | Invariant and screen IDs |
|---|---|---|---|
| Exam extension | Authorized professor previews conflicts, cost and replacement coverage before confirmation. Record reason, new expected finish and actual release separately. | Authorized roles, notice, approval and escalation thresholds, relief options and buffers within campus policy. | Protect personal class commitments and preserve actual attendance. Never infer extra writing time from checkout. D21/D24 → H13 → X15/D13 → H16 |
| Workload adjustment | Reschedule unfinished work only. Obtain worker consent and both professor and coordinator approvals by T−48 hours, measured from scheduled exam start. | Decision lead time, alert cadence, hold expiry and authorized alternate reviewers. | No shifting reported work to another week, no self-approval or hard-cap bypass. W10/W11 → P18 → D16 → W09 |
| Grading allocation | Weekly per section, round((enrollment + 15) / 15) to nearest whole hour. Optional explicit pooling. Miscellaneous work uses the same envelope. | Offset, divisor, rounding, time period, grouping, census, task shares and limits. | A course estimate never grants an individual extra hours. Validate divisor above zero and nonnegative results. D23 → D11 → P08 → P12 |
| Backup staffing | Start with ceil(required proctors / 3). Later recommend counts using historical withdrawal data. | Ratio, scope by room or compatible sitting, target, minimum history, activation and acknowledgement timers. | Two active holds per worker across campus. No conflicting commitments. Demand is not a guarantee of coverage. D22 → H04 → D14 → X08/X11 |

**Policy precedence.** Platform invariants → university restrictions → department version → dated term settings → permitted event exception. Resolve by effective time and scope. Store the version, source and reason with every decision. D24 previews people, rooms, funds and deadlines affected. Reconfirm material changes before changing accepted commitments. Never silently reprice historical work. Restore an older policy with a new effective version and retain the old audit trail.

## 2. System map

```mermaid
flowchart TD
  U["Workers · professors · coordinators · university · owner"] --> WEB["React + Vite PWA on Firebase Hosting"]
  SSO["University sign-in"] --> ID["Firebase Auth and tenant identity"]
  WEB --> API["Callable Cloud Functions + App Check"]
  ID --> API
  JOB["Cloud Scheduler and retry workers"] --> GATE
  API --> GATE["Verify tenant, active role, scope and policy version"]
  EXT["Roster · timetable · payroll calendar · course materials"] --> IM["Staged import and validation"]
  IM --> GATE
  GATE --> PEOPLE["Identity · appointments · calendar"]
  GATE --> PLAN["Course planning · grading · TA duties"]
  GATE --> EX["Exams · staffing · backup · attendance"]
  GATE --> CASE["Requests · messaging · protected cases"]
  PLAN --> CHECK["Eligibility · workload · budget"]
  PEOPLE --> CHECK
  EX --> CHECK
  CASE --> CHECK
  CHECK --> TX["Authorized transaction and audit event"]
  TX --> DB["Firestore records bounded by university"]
  TX --> OUT["Event delivery and scheduled follow-up"]
  DB --> VIEW["Role-scoped reads and reporting"]
  VIEW --> WEB
  OUT --> N["Push · email · in-app · calendar"]
  OUT --> EXT2["Authorized access and payroll handoffs"]
  OUT --> HEALTH["Retries · monitoring · independent escalation"]
  AI["Optional analysis and draft extraction"] -.-> PLAN
  AI -.-> CHECK
```

Workload and budget checks apply to changes affecting assignments or spending. A message or complaint must remain possible without available hours. Analysis supplies proposals only. The deterministic rules engine, authorized humans and transaction decide. Keep the current narrow read permissions. Browser state, links and notification text never confer authority.

## 3. Existing architecture and change boundaries

Source baseline [56fdc52](https://github.com/Bhargav-Shivbhakta/Scheduler/tree/56fdc52ed77a1f94acea153b14fcb00fe9ef4b04). [Engine contracts](../architecture/system-design-pack.md), [product spec](../product/plan-and-spec.md), [handoff](../../HANDOFF.md), [router](../../apps/web/src/app/routes.tsx). Contract presence does not prove build completion. Handoff lists worker screens on main, professor and coordinator work paused, and partial nightly health work.

| Engine contract | Existing concern | Revised scope to verify or add |
|---|---|---|
| Identity and tenancy | University session, allowlist and membership | Multiple verified identities, appointment history, dated authority, role change and rehire |
| Calendar | Events, busy blocks and lock timing | Course-linked sittings, census, closures, exceptions, payroll and future conflicts |
| Booking | Claim, release and over-cap flow | Holds, backup promotion, atomic switches, substitute acceptance and two-week changes |
| Rules | Eligibility, caps, time and enrollment | Effective policies, qualified duty checks, scenario preview and refusal reasons |
| Hours ledger | One person and week across units | Actual, allocated remainder, temporary holds, source references and correction deltas |
| Attendance | Personal codes, manual verification and disputes | End QR, actual duration, delegated approval, offline reconciliation and overrun |
| Feedback and scoring | Optional gated surveys and score | Authorized flags, evidence and independent review without automatic penalties |
| Notifications | Event alerts and reminders | Delivery state, private reply modes, acknowledgements, retry and fallback |
| Import | Roster and schedule | Source versions, staged comparisons, stale data and approved connectors |
| Reporting | Summaries and exports | Course, term, funding, staffing, TA utilization and aggregate institution views |
| Billing | Institutional entitlements | Platform subscription administration, isolated from wage and department budgets |
| Audit and retention | Actions, access and retention | Revision history, case access, restricted holds, revocation and approved recovery |

Follow engine public interfaces and events. Keep scheduling terms generic inside engines. The proposed course planning, employment, grading, budget, messaging and case workflows orchestrate engines through the application layer. They require explicit owners and persistence before build. Do not assume a new service for each feature.

## 4. Record ownership

```mermaid
flowchart TD
  UNI["University"] --> PER["Stable person"]
  PER --> LINK["Verified login identities"]
  UNI --> DEP["Department"]
  UNI --> TERM["Term and calendars"]
  DEP --> APP["Dated appointment and role"]
  PER --> APP
  TERM --> APP
  TERM --> SEC["Course offering and section"]
  DEP --> SEC
  SEC --> TEACH["Dated teaching assignment"]
  PER --> TEACH
  SEC --> PLAN["Assessment and duty plan"]
  PLAN --> PART["Section or group participation"]
  PART --> SITTING["Sitting"]
  SITTING --> ROOM["Room and supervisor"]
  ROOM --> SLOT["Funded position"]
  APP --> BOOK["Confirmed assignment or backup"]
  SLOT --> BOOK
  PLAN --> TASK["Grading portion or TA duty"]
  APP --> TASK
  BOOK --> AT["Attendance"]
  AT --> REC["Work record and versions"]
  TASK --> REC
  REC --> LED["Person-week ledger"]
  REC --> COST["Department funding record"]
  REC --> CASE["Review, correction and dispute"]
```

- **Identity.** University-scoped person reference, single or linked accounts and appointment-specific permissions. SDSU defaults to linked identities. Missing linkage routes to verified review. Prevent double-credit across roles. Revoke the ended scope immediately, including devices and calendar access as applicable. Former workers use an independently verified records path.
- **Course continuity.** Key by university, term, course and stable section ID. Names are labels. Preserve original approvers. Change instructors through effective-dated assignments. New professors receive authorized class records and pending actions, never previous private chats, favorites or quoted history. Create a fresh channel membership boundary.
- **Exams.** One assessment can have several sittings. Use membership links and group headcounts for separate sections, shared rooms, parallel rooms and split times. Do not merge unrelated courses just because times match. Keep room-level attendance, staffing and authority separate.
- **Work.** Bind each work segment to one appointment and source. Preserve raw timestamps, work date, submission and revision history. Do not collect student grade data, roster IDs, immigration details or worker syllabi. Keep sensitive employer and course records out of logs, previews and public listings.
- **Finance.** A cost obligation references its course and appointment, amount, dated rate and stage. A held replacement uses the original seat obligation plus any authorized incremental cost. University subscription charges are unrelated.
- **Messaging.** Keep channel, participant interval, delivery attempt, acknowledgement and edit versions distinct. Protected reports have separate readers and search exclusions. Store deadlines on tasks and requests, never exclusively in chat.

## 5. Critical writes and recovery

```mermaid
sequenceDiagram
  actor W as Worker
  participant C as Callable
  participant R as Eligibility
  participant L as Booking and ledgers
  participant Q as Delivery queue
  W->>C: Claim with selected backup releases and version
  C->>R: Check current scope, policy, buffers and appointments
  C->>L: Begin transaction and re-read seat, holds, weeks and funds
  alt Promotion already committed or seat taken
    L-->>W: Keep commitments and show current alternatives
  else Approval required
    L-->>W: Pending with expiry, no unapproved release
  else All conditions still valid
    L->>L: Release selected holds, claim once, record audit and delivery intents
    L-->>W: Confirm updated capacity
    L->>Q: Deliver committed events with deduplication
  end
```

Every change needs a request ID, actor and role, input versions, server time and a decision receipt. Retry contention against fresh data. Expiry must be enforced at decision time even when scheduled cleanup is delayed. Never send email inside a retried transaction. Deduplicate on event, recipient and channel, recheck access at delivery and expose exhausted retries.

| Workflow | State progression and failure path |
|---|---|
| Semester setup | Stage → validate → compare → authorize → publish → census revision. Conflicts go to review, stale feeds retain provenance. |
| Exam | Draft → declared → scheduled → locked/open → live → close → reconciled. Online/no-exam declarations avoid staffing. Urgent changes trigger acknowledgement and coverage checks. |
| Backup | Consented → held → promoted or expired/released. A late pending drop does not vacate a seat. Revalidate before promoting. Failure of acknowledgement escalates without double assignment. |
| Extension | Proposed → room impact preview → authorized change or denied → relief and alerts → actual checkout → exception review. Never modify all rooms by accident. |
| Adjustment | Proposed → consent → urgent dual review → commit both weeks or release temporary holds. Original plan survives failed approval. Inside cutoff seek relief. |
| Grading | Allocated → logged → weekly submitted → verified or questioned → correction and independent appeal. Late entries stay reportable. Weekly close never delays official reporting. |
| Emergency work | Remaining scope → approval → qualified volunteers → temporary access → completed units → revoke. Escalate uncovered scope only. |
| TA duties | Contract → assigned → weekly summary → verification → next-term utilization. Refuse excess assignments. Keep unanticipated work evidence separate. |
| Requests | Filed → owner → response → accepted, countered or escalated → closure. Preserve original deadline through amendments. Track external resolution separately. |
| Messaging | Authorized send → queued → delivered → acknowledged if required → archived. Eligible readers only after role changes. Independent case routing and no circular reassignment. |

## 6. Capacity, estimates and boundary examples

- **Staffing.** Choose the smallest covered tier per room. For the first four capacities (35, 70, 105, 140), a positive tolerance t triggers the next ISA at capacity + t. When disabled trigger only above capacity. Keep the approved later capacities 190, 240, 290 and so on. Validate tolerance so thresholds stay increasing. With t=15, 49→1, 50→2, 71+69 in separate rooms→2+2, 154→4, 155→5, 190→5, 191→6. No staff for an empty room. Separate approved TA offsets and supervisors.
- **Grading.** Positive enrollment only. Two 75-person sections yield 6+6 separately versus 11 when explicitly pooled. One 300-person section yields 21 course hours, requiring eligible distribution. Reserve miscellaneous duties within the allocation. Refresh the first two weeks, then freeze the planning snapshot. This approved planning default is not asserted as an official SDSU formula.
- **Rescheduling.** With ten booked next week and one moved, nine hours remain against a 20-hour example. At T−48 both approvals must have committed. Late or absent approval expires the temporary hold. Actual work stays in its original period even when it exceeds the plan.
- **Backups.** Six positions yield two suggested backups. Under a simple independent 10% withdrawal assumption, two cover up to two withdrawals with 98.42% probability. At 20% the figure drops to 90.11%. These are hypothetical. Account for correlated events, room eligibility and activation cutoff. Never present an estimate as availability. A contact-only list is the fallback until binding standby terms are cleared.
- **Funding and workload.** From authorized capacity subtract each distinct obligation once, including other jobs, remaining allocation, confirmed duty, potential activations and incremental change holds. Do not add reported hours to the full allocation that already includes them. Reconcile forecasts, reserved costs, pending work and verified amounts by version. Forecast final grading, peak simultaneous staffing and protected contingency before offering flexible spend.
- **Time.** Use campus-local workweek and payroll boundaries, store instants and zone, handle daylight saving explicitly. Use raw minutes for overlap. Default class gap 15 minutes and two shift buffers 30 minutes together. Default one shift per day and three weekly. Keep CS ten-minute upward rounding distinct from planning and raw minutes. Split cross-boundary work without rounding twice.

## 7. Permission and notification boundaries

| Role | Can initiate or decide | Boundary |
|---|---|---|
| ISA | Claim, switch, enter time, correct, report and appeal | Own records. No peer direct messages or self-approval. |
| TA, GA, custom worker | Contract reports and designated tasks. Delegated attendance only with explicit authority. | Contract duties do not become ISA punches. Professor reviews delegated sign-off. |
| Professor | Section plans, nominations, task review and authorized exam operations | No unilateral staffing reduction or budget increase. No prior chats on handover. |
| Coordinator or backup | Scoped funding, exceptions, staffing, reviews and broadcasts | Respect expiry, department scope, conflicts and restricted reports. |
| Independent reviewer | Assigned case or escalation | No blanket access to unrelated employment or messaging history. |
| University administrator | Identity, calendars, limits, integrations and aggregate reporting | Access by authorized purpose and tenant. |
| Owner | Platform operations, trials and billing | No routine institutional data. Explicit scoped support grants expire. |

| Trigger | Recipient and recovery |
|---|---|
| Unfilled seats | Eligible workers at 72, 48 and 24 hours. Add host and coordinator at 24. Urgent gaps cannot be muted. |
| Activation | Assigned worker plus host and coordinator. Initial configurable cutoff six hours. Escalate missing acknowledgement after configurable 30 minutes. |
| Room change or extension | Affected workers and supervisors. Track receipt, conflicts and relief. Reconcile nonresponders. |
| Time entry | Weekly Sunday 11:59 pm campus time. Review within 48 hours or earlier payroll deadline. Late entry goes immediately to professor. Three distinct late workdays in rolling 30 alert professor, five alert both. |
| Checkout | Direct professor checkout auto-approves normal time. Delegate creates pending hours. Missing scans require review. Record reasons and compare unusual additions. |
| Approval or incident | Time-limited backup then independent escalation. If no reviewer is available, institutional queue retains owner and overdue state. No automatic approval. |
| Messaging | App and email, acknowledgement when required, five-minute audited edits and read-only exam thread at actual end +48 h. Sensitive alerts omit content. |

## 8. Integration, AI and release checks

Inputs are self-entry, coordinator entry, approved spreadsheets, document extraction, institution APIs, scheduled sync and controlled file exchange. Not all connectors exist. Validate source and term, preview before publish, quarantine conflicting facts and recheck affected commitments. Calendar feeds must be revocable. University time reporting and employment authorization remain external until independently validated.

Professor materials → source-linked extraction → deduplicate against course plan → human review → explicit support selection → eligibility and funding checks. No access grants, adverse actions, messages or spending from an AI draft. Maintain manual entry. Show prediction assumptions, data freshness and confidence. Deterministic fallback is required.

**Reconciliation before production.** [Rules](../rules/rules.yaml), [decision register](../decisions/README.md), [audit](semester-audit.md) and [feature register](../product/feature-details.md) require explicit updates after design authorization. P-03 chat, P-06 attendance, P-12 tiers, P-40 request timing, P-51 payroll, P-71 offboarding, P-72/73 drop rules, P-74 openings and P-75 grading require verification. Keep identity linking, standby terms, institutional authority, privacy, retention and official calendars as launch checks. Verify real device scanning, no-show recovery, concurrent imports, switches, retries, permissions, delivery failures, funding races and recovery before release. No model result certifies production.

**Recommended design review sequence.** First verify identity → employee capacity → professor planning → coordinator impact across the same synthetic course. Then cover exam day and exceptions, grading and corrections, requests and messaging, institution and owner operations. Validate multiple roles, accessible states and the existing device matrix before lifting P-80.
