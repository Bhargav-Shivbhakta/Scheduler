# Scheduling Platform — System Design Pack (Phase 1)

Dec 15, 2026 · @Bhargav

## Summary and scope

**Status: verified in 3 rounds; all required fixes applied. Ready for CEO review.** Two independent verifiers review this pack before it goes to the CEO; their findings and fixes are recorded in the Verification record section.

This pack defines the data model, engine interfaces, data flows, API contracts and security model that every build task must follow. CEO approval of this pack is the Phase 1 gate; no feature code is written before it.

- **Source of truth:** [Scheduling Platform — Plan & Spec](https://claude.ai/artifact/RcdKJgBBZkvQrBRWTbwHux) holds the product rules. This pack says how they are built.
- **In scope:** Identity and tenancy, Calendar, Booking, Rules and Audit engines (Phase 2), plus the interfaces the proctoring pack needs from the other engines.
- **Out of scope here:** screen designs (design system, separate deliverable), survey questions, pricing and billing details.
- **Language rule:** engines use general words. Proctoring words appear only in the proctoring pack, mapped in the next section.

## Domain model

The engines know 14 general concepts; the proctoring pack gives each one its proctoring name and meaning.

| General concept (engines) | Proctoring meaning (pack) | Owned by |
| --- | --- | --- |
| Organization | University | Identity and tenancy |
| Unit | Department | Identity and tenancy |
| Person | Admin, professor or ISA (one record per human) | Identity and tenancy |
| Membership | A person's role in one unit (admin, host, worker) | Identity and tenancy |
| Term | Semester | Calendar |
| Offering | Course section (subject, catalog, section, meeting pattern, enrollment) | Calendar |
| Location | Room | Calendar |
| Event | Exam (midterm or final) | Calendar |
| Busy block | An ISA's own class or blocked time | Calendar |
| Slot | One ISA position at one exam | Booking |
| Assignment | An ISA holding a slot | Booking |
| Policy | Staffing tiers, caps, lock window, alert times, hour limits | Rules |
| Ledger week | One ISA's allocated and claimed hours for one week | Hours ledger |
| Audit entry | Any change, who made it and when | Audit |

**Role names in engines:** `org_admin`, `unit_admin`, `host` (professor), `worker` (ISA). A person can hold several memberships, for example a host in one unit and a worker in another.

## Firestore data model

Every record lives under its organization. Records about a person's whole week (bookings, hours, classes) live under the person, so one document per person orders all of that person's claims across every department. Records whose parts need different readers are split into separate documents, because Firestore rules apply to whole documents only.

| Collection path | Holds | Key fields | Written by |
| --- | --- | --- | --- |
| `orgs/{o}` | Organization (server only) | slug, ssoTenantId, ssoProviderId, ssoSubjectAttribute, plan, status, agreementSignedAt, hecvatRef, sessionPolicy | Platform owner |
| `orgs/{o}/public/profile` | What members may see | name, timezone | Platform owner |
| `orgs/{o}/policy/current` | Organization policy | softWeeklyMinutes (1200), hardWorkWeeklyMinutes (1200), workweekStartDay (1), hour ceiling (T-20), retention schedule | Org admin |
| `orgs/{o}/people/{p}` | Person (`p` = the `pid` claim) | emailLower, displayName, samlSubject, authUid, orgAdmin, status, tokensValidAfter (Timestamp), lastActiveAt, notificationPrefs, calendarTokenHash; plus \`emailIndex/{emailLower}\` to keep people unique | Identity engine |
| `orgs/{o}/people/{p}/booking/{termId}` | Per-person booking record, the serialisation point for every claim | assignments\[\] (slotPath, unitId, eventId, startsAt, endsAt, minutes), busyIntervals\[\], enrolledOfferingIds\[\], pendingSurveyCount, activeHold, holdsToday | Booking engine only |
| `orgs/{o}/people/{p}/ledgers/{weekKey}` | Hours for one week, all departments | allocatedByUnit {unitId: minutes}, workMinutes, entries\[\] (slotPath, unitId, minutes), version (T-29) | Hours ledger engine |
| `orgs/{o}/people/{p}/busyBlocks/{id}` | Own classes and blocked times | source (roster, self), pattern or startsAt/endsAt | Import engine, worker via function |
| `orgs/{o}/people/{p}/enrollments/{offeringId}` | Courses the ISA is enrolled in (FERPA data) | offeringId, termId | Import engine |
| `orgs/{o}/units/{u}` | Unit | name, status | Org admin |
| `orgs/{o}/units/{u}/memberships/{p}` | Roles in a unit | roles\[\], active, defaultGradingMinutesPerWeek | Identity engine |
| `orgs/{o}/units/{u}/policies/current` | Unit policy | tiers\[\], weeklyClaimCap (3), dailyShiftCap (1), lockDays (7), alertHours \[72, 48, 24\], bufferMinutes (15), roundToMinutes (30), lateDropHours (24), checkInWindow, surveyGate | Unit admin |
| `orgs/{o}/terms/{termId}`, `orgs/{o}/locations/{id}` | Terms, rooms | name, dates / code, name | Org admin, Import engine |
| `orgs/{o}/units/{u}/offerings/{id}` | Offering | termId, subject, catalog, section, classNbr, component, hostIds\[\], pattern, locationId, enrollment, mode, noExams | Import engine |
| `orgs/{o}/units/{u}/events/{e}` | Event | offeringId, hostIds\[\], kind, startsAt, endsAt, locationIds\[\], headcount, requestedExtraSlots, requiredSlots, shortNotice, status, lockAt, lockedAt, alertsSent\[\], version | Calendar engine |
| `orgs/{o}/units/{u}/events/{e}/slots/{s}` | Slot, public part (members read it; the event's hosts do not, they use `slots.hostSlots`, which shows held as open, T-56) | state, unitId, eventId, offeringId, startsAt, endsAt, locationId, held, creditMinutes, version | Booking engine only |
| `…/slots/{s}/private/assignment` | Who holds the slot | assigneeId, hostIds\[\], claimedAt | Booking engine only |
| `…/slots/{s}/private/hold` | Who holds the slot and until when (server-only, T-53) | holderId, until, requestId | Booking engine only |
| `orgs/{o}/units/{u}/drops/{id}` | Drop history | eventId, slotId, personId, at, late | Booking engine |
| `orgs/{o}/units/{u}/checkins/{e}_{p}` | Check-in | personId, hostIds\[\], method, at, hostConfirmedAt | Attendance engine |
| `orgs/{o}/units/{u}/checkinWindows/{e}` | The event's check-in window (T-79, retention `attendance`; deleted with the event's records) | opensAt, closesAt, extended, firstCodeShownAt, firstHostConfirmAt, state | Attendance engine only; clients denied, read through `attendance.window` |
| `orgs/{o}/units/{u}/substitutions/{e}_{s}` | One walk-in substitute and the coordinator's decision (retention `attendance`, L16-8; no ID data) | absentPersonId, walkInPersonId, idCheckAttested, status, decidedBy, reasonCode, originalAbsent, amendedAt | Attendance engine only; the walk-in reads their own through the summary |
| `orgs/{o}/units/{u}/substitutionLocks/{e}_{p}` | One pending request per walk-in (operational; deleted with the event's records) | substitutionId | Attendance engine only |
| `orgs/{o}/units/{u}/walkInSearches/{e}_{h}` | Number of name searches a host made for an event (operational; deleted with the event's records) | count | Attendance engine only |
| `orgs/{o}/units/{u}/surveys/{e}_{rater}_{ratee}` | Pending or done survey | kind, raterId, rateeId, status, dueAt, lastEventOfTerm | Feedback engine |
| `orgs/{o}/units/{u}/responses/{id}` | Submitted answers, with rater | surveyId, raterId, rateeId, answers | Feedback engine |
| `orgs/{o}/units/{u}/feedback/{p}` | What the rated ISA sees: ratings per exam, without rater ID | items\[\], score, reliability | Feedback engine |
| `orgs/{o}/units/{u}/disputes/{id}` | Dispute of a rating | responseId, personId, note, status, resolution | Feedback engine |
| `orgs/{o}/units/{u}/imports/{id}` | Import job | kind, status, issues\[\], fileRef | Import engine |
| `orgs/{o}/outbox/{id}` | Message to send; ID is deterministic, e.g. `{eventId}_{threshold}_{recipient}` | channel, recipientId, template, data, sendAfter, status, leaseUntil | Notifications engine |
| `orgs/{o}/domainEvents/{id}` | Engine events, written inside the same transaction as the change | type, payload, at (immutable; consumers mark processing in `consumerMarks/{consumer}/events/{eventId}`, T-24/T-25) | All engines |
| `orgs/{o}/audit/{id}` | Audit entry, written inside the same transaction | actorId, action, target, before, after, at | Audit engine (append-only) |
| `orgs/{o}/rateLimits/{p}_{action}` | Attempt counters | count, windowStart | Functions |

**Conventions**

- Times are UTC timestamps, shown in the organization's time zone. A `weekKey` is the ISO week in that time zone, and an event counts in the week it starts.
- Durations are whole minutes. Defaults shown in brackets match the product spec and can be changed per unit or organization.
- Every record has `createdAt`, `updatedAt` and `updatedBy`. Events and slots also carry `version`.
- IDs are random except where a deterministic ID makes a retry harmless (outbox, surveys, check-ins).
- Copies such as `startsAt` and `hostIds` on slots, check-ins and assignments exist so that every rule and query checks one document. They are updated in the same transaction as the original.
- Records are kept for each organization's retention schedule, then deleted by a job. Nothing is deleted earlier, except on that organization's request.
- Check-in codes are never stored. They are computed from a secret key held in Secret Manager.
- Collection-group indexes: slots (state, unitId, startsAt), outbox (status, sendAfter), surveys (raterId, status), events (unitId, startsAt).

## Engine interfaces

Each engine exposes a small set of functions in its `index.ts` and emits events; nothing else is visible to other engines.

| Engine | Public functions | Events emitted |
| --- | --- | --- |
| Identity and tenancy | `resolveSession(idToken)`, `requireRole(ctx, unitPath, role)`, `requireHostOf(ctx, eventPath)`, `upsertPeopleFromRoster(unitPath, rows)`, `deriveHostsFromSchedule(unitPath, rows)`, `createUnit(ctx, input)`, `appointAdmin(ctx, unitPath, personId)` | `person.added`, `person.removed`, `membership.changed` |
| Calendar | `createEvent(ctx, input)`, `updateEvent(ctx, eventPath, patch, version)`, `cancelEvent(ctx, eventPath, reason)`, `setBusyBlock(ctx, input)`, `removeBusyBlock(ctx, id)`, `listEvents(ctx, unitPath, range)` | `event.created`, `event.updated`, `event.locked`, `event.cancelled` |
| Booking | `openSlots(eventPath)`, `claimSlot(ctx, slotPath, confirmation?)`, `releaseSlot(ctx, slotPath)`, `holdSlot(ctx, slotPath)`, `applyEventChange(eventPath)`, `releaseAllForPerson(personId, unitPath)`, `listOpenSlots(ctx)` | `slot.opened`, `slot.claimed`, `slot.released`, `slot.unfilled` |
| Rules | `getPolicy(unitPath)`, `requiredSlots(headcount, rooms, extra)`, `checkEligibility(booking, slot, policy)`, `lockTimeFor(event, now)` | `policy.changed` |
| Hours ledger | `creditMinutesFor(event, policy)`, `weekKeyFor(orgTz, startsAt)`, `checkHours(ledger, minutes, orgPolicy)`, `setAllocation(ctx, personId, unitPath, minutes)` | `ledger.overCap` |
| Attendance | `currentCode(ctx, eventPath)`, `checkIn(ctx, eventPath, code)`, `hostConfirm(ctx, eventPath, personIds)` | `attendance.checkedIn`, `attendance.noShow` |
| Feedback and scoring | `createPendingSurveys(eventPath)`, `submitResponse(ctx, surveyPath, answers)`, `computeScore(personId, unitPath)`, `disputeRating(ctx, responseId, note)`, `resolveDispute(ctx, disputeId, resolution)` | `survey.due`, `survey.submitted`, `score.updated` |
| Notifications | `enqueue(tx, message)`, `cancelQueued(tx, match)`, `updatePrefs(ctx, prefs)`, `calendarFeed(token)` | `message.sent`, `message.failed` |
| Import | `startImport(ctx, kind, file)`, `listIssues(importId)`, `applyFix(ctx, importId, fix)`, `commitImport(ctx, importId)` | `import.committed` |
| Reporting | `coverage`, `forecast`, `hoursExport`, `overCapList`, `coursesWithoutExams` (each takes ctx and a unit or org path) | — |
| Billing | `planFor(orgId)`, `recordUsage(orgId, metric, n)` | `billing.limitReached` |
| Audit and retention | `record(tx, orgId, entry, deps)`, `emit(tx, orgId, event, deps, id?)`, `recordRead(tx, ctx, disclosure, deps)`, `list(ctx, filter, deps)` (see T-21, T-22, T-24), `exportOrg(ctx)`, `deleteOrg(ctx)`, `purgeExpired(orgId)` | — |

- `ctx` is built on the server from the verified ID token and the person's membership documents, which are the source of truth. Claims on the token are only a fast path for security rules.
- Every function takes full resource paths. It loads the record, checks that the path's organization and unit match `ctx`, then checks the role. Host actions also check that the caller is one of the event's `hostIds`.
- Every function returns a result or a typed error (see API contracts), never an untyped exception.
- Functions that change state write their audit entry, domain events and outbox messages in the same transaction (`tx`), so none of them can be lost. Consumers process each domain event at least once and skip IDs they have already handled.

## Slot lifecycle

Every slot moves through seven states, and only the Booking engine changes a slot's state. One move leads back out of `no_show`: `no_show → checked_in`, used only for an approved correction or for a host's confirmation within 24 hours after the event ends (T-42, T-44).

*Diagram: A slot opens 7 days out and ends completed, no-show or cancelled (Slot lifecycle · 7 states)*

Only the unit admin can cancel a locked exam; the host can cancel before the lock. A drop is allowed only before the exam starts. A survey hold (flow 6) is not a separate state: it marks an Open slot as reserved for 2 minutes, and every read treats an expired hold as Open.

## Key data flows

Nine flows cover the proctoring use case. Every flow that changes state writes its audit entry, domain events and outbox messages in the same transaction as the change.

**1. Semester import**

1. The unit admin uploads the schedule, enrollment and roster files. The Import engine stores them privately and maps their columns.
2. Checks, each with a code shown on the review screen: Class Nbr and Section present; header row found; times read as text and "ARR" as no fixed time; faculty IDs read as text and matched to emails (never displayed); paired lab rows merged; only LEC, LED and LLC get exams, LAB and TAC count only as busy time; lectures with no instructor; large online lectures; only head counts imported, never student names.
3. The admin fixes or accepts each issue, then commits. Offerings, locations, host memberships (from the instructor field), ISA memberships, enrollments and busy blocks are written in batches, with an audit entry. A transaction per ISA then replaces only \`busyIntervals\` and \`enrolledOfferingIds\` in the booking record, keeping its assignments and counts, so it cannot overwrite a claim made at the same moment. Busy times stay as weekly patterns rather than expanded dates, which keeps each record under 100 KB.

**2. Post an exam**

1. A host picks one of their offerings. Calendar pre-fills time and room. The host can add extra ISAs, never fewer than the tier gives. Exams whose start has already passed are rejected.
2. Rules sets `requiredSlots` = max(tier, one per room) + extra. `lockAt` = start − 7 days.
3. If `lockAt` is already past, the same transaction marks the event `shortNotice`, locks it, opens its slots and writes one domain event; a consumer then sends the digests, so posting stays fast. Unfilled alerts fire only for thresholds still ahead at opening. The host can correct a short-notice exam for 15 minutes after posting; those edits go through the same change path as flow 8, so bookings and ledgers stay correct.
4. Otherwise the slots are created `closed`.

**3. Lock and open (job)**

In one transaction per event: if `lockedAt` is empty, set it, set status `locked`, set slots `open`, and write one domain event. A digest message per eligible worker is queued with a deterministic ID, so a repeated run sends nothing twice. Full eligibility is checked only at claim time.

**4. Claim a slot** (one transaction)

1. Read: the slot, its private assignment, the event, both policies, the worker's booking record for the term, and the ledger for that week. No queries; every value is in those documents.
2. Reject with a typed error if: slot not open (an expired hold counts as open); event not locked or already started; worker not an active member; offering in `enrolledOfferingIds`; time overlaps a `busyInterval` or another assignment; weekly or daily cap reached; proctoring minutes would pass `hardWorkWeeklyMinutes`; `pendingSurveyCount` > 0.
3. If allocated plus proctoring minutes would pass `softWeeklyMinutes`, the slot is not assigned. The request must carry a reason, else it is rejected with `NEEDS_HOUR_REASON`. With a reason, the same transaction marks the slot held for this worker, writes an over-cap request (`overCapRequests/{id}`: slotPath, personId, projectedMinutes, reason, status pending, expiresAt = exam start − 24 h) and queues a notice to the unit admins (the department coordinators). Flow 10 decides it.
4. Write: slot `assigned` (`version + 1`), private assignment, booking record (new assignment, counts), ledger minutes, the confirmation if any, audit entry, `slot.claimed` event, calendar-feed refresh message.

When two workers claim the last slot at once, the server transactions lock the slot: one commits, the other retries, sees `assigned` and gets `SLOT_TAKEN` with similar slots. After 5 retries with jittered back-off (6 attempts at most) the caller gets `BUSY_RETRY` (T-34).

**5. Drop a slot**

Allowed only while the event is locked and has not started. One transaction: slot back to `open`, private assignment cleared, booking record and ledger reduced, a `drops` record written (late if inside `lateDropHours`), the worker's queued reminders cancelled, and slot-reopened alerts queued. Dropping a slot you no longer hold returns the current state, not an error.

**6. Survey hold**

Only a worker with a pending survey, on a slot whose exam is within 72 hours, can hold it: one active hold at a time, at most 3 a day. The hold reserves the slot for 2 minutes but does not lift the survey gate. Submitting the survey runs the same claim checks inside the submit transaction. If they pass, the claim completes. If another survey is still pending or the claim needs an over-20 request, the hold stays and the app asks the worker to finish the claim.

**7. Check in**

1. From 15 minutes before start until 10 minutes after it (never past the end, one 10-minute extension by a host), the host's exam screen lists the assigned ISAs. The window document `checkinWindows/{eventId}` holds `opensAt`, `closesAt` and when a code was first shown; each slot carries `checkInClosesAt`, and the close-out job runs every minute on it (T-79). When an ISA arrives, the host taps their name and the screen shows that ISA's personal code: HMAC(secret key, eventId + personId + 60-second window), as 6 digits and a QR code.
2. The ISA enters or scans their own code. The server accepts it only from that ISA, for the current window plus 10 seconds of grace, with 5 attempts per minute. A code is useless to anyone else, and an absent ISA never gets one, because the host hands it out in person.
3. If an ISA's phone fails, the host taps "Mark present" next to their name (undo for 10 s). When the window closes, assignments with no check-in become `no_show` only if check-in ran; otherwise they become `unconfirmed` with the record "not run" and the minutes kept. Walk-in substitutes go through `substitutions/{eventId}_{slotId}` and a coordinator decision (P-59, T-79).

**8. Admin changes a locked exam**

1. Only the unit admin can move, change or cancel a locked exam. One transaction updates the event and its slot copies, sets status `changing` with a new version, and writes an `event.changed` domain event. Claims and drops on that exam are refused with `EVENT_CHANGING` while it lasts.
2. A consumer rechecks each assignee against their booking record, keyed on assignment and event version so a retry does nothing twice: conflicting assignments are released, credit minutes recomputed, and ledger minutes moved to the right week. It retries until every assignee is done, then sets the status to `locked`, or `cancelled` for a cancellation. If an exam stays `changing` for more than 10 minutes, the unit admin and the platform on-call are alerted.
3. On cancel, the same consumer releases every assignment, reduces ledgers and cancels queued reminders. Assignees get push and email, the host gets email.
4. Host changes from a new import (`hostIds`) spread the same way, through a domain event and a consumer.

**9. Roster removal and surveys**

- When a person is removed from a unit's roster, `releaseAllForPerson` frees their future slots and alerts eligible workers, and their sessions are revoked.
- When an event completes, the Close out job creates surveys with deterministic IDs and raises each worker's `pendingSurveyCount` in their booking record. After the worker's last exam of the term the gate is not applied; they only get reminders.
- Each submission lowers the count, updates the ISA's feedback view and recomputes the score once 3 rated exams exist.

A busy block that overlaps a slot the worker already holds is saved with a warning, and the worker is asked to drop that slot or keep it.

**10. Over-20 request**

1. A unit admin (department coordinator) opens the request, checks the ISA's actual timesheet outside the platform, and approves or declines with a fixed reason code and no free text (`overcap.decide`).
2. Approve: the coordinator must tick "Total hours this week, including other campus jobs, stay within 20". One transaction re-runs every claim check except the soft limit, assigns the slot, lowers the worker's grading allocation for that week so allocated + proctoring stays within the soft limit, records the decision with the approver and time, and notifies the ISA not to grade beyond the new allocation. Reasons are preset codes only; no free text is stored (T2-008, Legal pre-review). Decline: the hold is released, the slot reopens and the ISA is notified.
3. A request still pending at `expiresAt` (the earlier of 24 hours after it was made and 24 hours before the slot starts, decision P-40) is marked `expired` by the 5-minute request job, and the slot reopens; no request is made when less than 60 minutes would remain.
4. Requests, reasons and decisions are FERPA records: readable by the ISA and unit admins only, audited, never used in the Proctor Score.

## API contracts

The browser calls HTTPS callable Cloud Functions only, protected by App Check. Each one takes full resource paths, checks organization, unit, role and (for host actions) ownership, validates its input against a schema, and returns a result or a typed error.

| Function | Caller | Input | Returns |
| --- | --- | --- | --- |
| `events.create` | host of the offering | offeringPath, kind, startsAt, endsAt, locationIds\[\], inPerson, extraSlots | event (locked and open if short notice) |
| `events.update` / `events.cancel` | host before lock; unit\_admin after | eventPath, patch or reason, version | event |
| `slots.listOpen` | worker | range? | open slots with eligibility reason |
| `slots.claim` | worker | eventPath (Booking `claimAny` picks the slot; `slotPath` only for the caller's own hold), overCapReason? | assignment (T-47) |
| `slots.drop` | assignee | slotPath | slot, late flag |
| `slots.hold` | worker with a pending survey | slotPath | holdUntil |
| `busy.add` / `busy.remove` | worker (own) | interval or pattern / id | busy block |
| `attendance.code` | host of the event | eventPath | code, validUntil |
| `attendance.checkIn` | assignee | eventPath, code | check-in |
| `attendance.confirm` | host of the event | eventPath, personIds\[\] | check-ins |
| `surveys.pending` / `surveys.submit` | rater | — / surveyPath, answers | surveys / response |
| `ratings.dispute` | rated worker | responseId, note | dispute |
| `disputes.resolve` | unit\_admin | disputeId, resolution | dispute |
| `ledger.setAllocation` | unit\_admin | personId, unitPath, minutesPerWeek | allocation |
| `prefs.update` | self | mutable notification types | prefs |
| `calendar.rotateToken` | self | — | new feed URL |
| `imports.start` / `.fix` / `.commit` | unit\_admin | kind, fileRef / importId, fix / importId | import job |
| `policy.update` | unit\_admin (unit), org\_admin (org) | patch | policy |
| `units.create` / `admins.appoint` | org\_admin | name / unitPath, personId | unit / membership |
| `reports.coverage` / `.forecast` / `.hours` / `.overCap` / `.noExams` | unit\_admin; org\_admin for whole org | path, range or termId | data, or export as a short-lived signed URL |
| `org.export` / `org.delete` | org\_admin, with platform confirmation | — | export file / deletion job |
| overcap.request / .confirm / .withdraw | worker (own request) | eventPath or requestPath, reason code, `textVersion`, exact `maxGradingMinutes` | request, slot held until `expiresAt` |
| overcap.decide | unit\_admin (department coordinator), never the requester | requestPath, approve (with `coordinatorConfirmed`, `coordinator-v1`) or decline (fixed reason), expected version | request with decision; assignment if approved |
| overcap.get / .list | the worker (own) or unit\_admin | requestPath or unitPath, page | request; every read writes a disclosure record |

The calendar feed is a plain HTTPS endpoint, `/ics/{token}`; only a hash of the token is stored, and rotating it ends the old URL.

**Typed errors** (shown to users as plain sentences)

| Code | Meaning |
| --- | --- |
| `NOT_AUTHORIZED` | Wrong organization, unit, role, or not the host of this exam |
| `INVALID_INPUT` | Input failed schema validation |
| `VERSION_CONFLICT` | Someone else changed the record; reload |
| `EVENT_LOCKED` | Exam is inside the lock window |
| `EVENT_STARTED` | Exam has started; claims and drops are closed |
| `SLOT_TAKEN` | Slot was claimed first; similar slots attached |
| `NOT_ELIGIBLE` | With a reason: time conflict, enrolled in course, weekly cap, daily cap, survey pending |
| `NEEDS_HOUR_REASON` | Allocated plus claimed hours go over the soft limit; send a reason to request coordinator approval |
| `HOUR_CAP_HARD` | Proctoring alone would go over the hard limit |
| `HOLD_NOT_ALLOWED` | No pending survey, exam not within 72 hours, or hold limit reached |
| `CODE_INVALID` | Wrong or expired check-in code |
| `RATE_LIMITED` | Too many attempts; try again shortly |
| `BUSY_RETRY` | Very high demand on this slot; try again |
| EVENT\_CHANGING | An admin is changing this exam; try again in a moment |

Retries are harmless: claiming a slot you already hold returns that assignment, dropping a slot you no longer hold returns its current state, and holding a slot you already hold returns the existing `holdUntil`.

## Scheduled jobs

Eight jobs run on Cloud Scheduler. Runs can repeat or overlap, so every job changes state inside a transaction that checks a marker first (`lockedAt`, `alertsSent[]`, deterministic IDs), and does nothing if the work is already done.

| Job | Runs | Does |
| --- | --- | --- |
| Lock and open | Every 5 minutes | Locks events past `lockAt` and opens their slots (flow 3) |
| Unfilled alerts | Every 15 minutes | At 72, 48 and 24 hours before start, queues one alert per threshold to eligible workers; at 24 hours also to host and unit admin |
| Exam reminders | Every 15 minutes | Assignees at 24 and 2 hours before; host at 24 hours |
| Close out | Every 15 minutes | After an event ends: marks no-shows, creates surveys, raises pending counts |
| Survey reminders | Hourly | Workers at 24 and 48 hours after the exam; hosts at 24 and 72 hours; "Feedback needed" after a term's last exam |
| Weekly summary | Hourly | Picks organizations where it is Monday 7:00 local time and queues each worker's hours summary |
| Outbox sender | Every minute | Leases a batch of up to 500 messages (`status = sending`, `leaseUntil`), sends with an idempotency key to the provider, retries with back-off, skips muted non-urgent types |
| Retention | Daily | Deletes records past each organization's retention schedule and expired export files |

Urgent staffing alerts and survey reminders cannot be muted. Each job records its last successful run, and an alert fires if any job misses two runs in a row.

## Security rules model

The browser can read a narrow set of records and write none; every write goes through Cloud Functions running with server credentials.

**Sign-in and claims**

- The blocking function accepts only the organization's configured SSO provider (\`ssoProviderId\`) and matches the person by the configured stable attribute (\`ssoSubjectAttribute\`: persistent NameID or eduPersonPrincipalName), never by email alone or from another provider; the IdP must assert the email. Sign-in also requires the organization to be active with a recorded data agreement and HECVAT reference. It checks that the sign-in tenant belongs to the organization, and denies sign-in when no active roster record exists.
- The token gets compact claims: `orgId`, `pid` (person ID), `oa` (org admin flag), and a short map of unit IDs to role bit flags. Above 15 memberships the map is left out, and the rules fall back to reading the membership document.
- When a person is removed, their refresh tokens are revoked and every function verifies tokens with revocation checks, so no action succeeds after removal. Rules rely on the token, so read access can last until it expires (at most 1 hour); an extra check against `tokensValidAfter` is added only for feedback, responses and ledgers, and tested with live listeners.
- Admin roles take effect only when the token proves multi-factor sign-in (second factor or an IdP authentication-context claim the organization names); without it the session gets non-admin roles. Sessions end after 12 hours of inactivity and after 7 days in total (adjustable per organization, error SESSION\_EXPIRED). The unit-role claim \`u\` is dropped, not an error, if claims would exceed the size limit; rules then read the membership document. Refresh tokens are revoked after the removal commits.

| Collection | Who can read | Browser writes |
| --- | --- | --- |
| `orgs/{o}`, `outbox`, `domainEvents`, `rateLimits` | Nobody | None |
| `public/profile`, `terms`, `locations`, unit `policies` | Members of the org or unit | None |
| `people/{p}` and everything under it | `pid == p` only; admins see hours through reporting functions, filtered to their own unit | None |
| `memberships/{p}` | `pid == p`; unit\_admin | None |
| `offerings`, `events`, public `slots` | Members of the unit | None |
| `slots/{s}/private/assignment` | Assignee, `pid in hostIds`, unit\_admin | None |
| `drops`, `disputes` | The person they are about; unit\_admin | None |
| `checkins` | The person checked in, `pid in hostIds`, unit\_admin | None |
| `surveys` | Rater (`raterId == pid`); unit\_admin | None |
| `responses` | Rater; unit\_admin | None |
| `feedback/{p}` | `pid == p`; unit\_admin | None |
| `imports` | unit\_admin of that unit; org\_admin | None |
| `audit` | None (admins read only through the logged `audit.list` function, T-22) | None |

- The default rule denies everything. Every rule checks the path's `orgId` against the token, and needs only the document being read, so list queries work.
- Workers see their own ratings and comments per exam in `feedback`, without the rater's ID. Raw responses stay with the rater and the admin.
- Reads of scores, feedback, responses and exports are logged with `recordRead`.
- Rules tests run in CI on the emulator, using the exact queries the app makes, from the wrong organization, unit, role and person.

## Threat model

The highest risks are one university seeing another's data, workers faking attendance, and someone gaming slot claims; each has a control and a test.

| Threat | Example | Control | Test |
| --- | --- | --- | --- |
| Cross-tenant access | A user at one university reads another's scores | Separate SSO tenants; `orgId` checked by every rule and function; full paths on every call | Every collection and function tried from the wrong org |
| Privilege escalation | A host edits or reads codes for another professor's exam | Role plus ownership check (`pid in hostIds`) on host actions; roles from membership documents | Same-unit, different-host tests |
| Double booking or cap bypass | One ISA claims in two departments at once and passes 20 hours | Per-person booking record and ledger read and written in every claim transaction | Concurrent claims by one person across units and weeks |
| Faked attendance | Code texted to an absent worker | Personal code per ISA, shown only when the host taps that ISA's name in person; valid only for that ISA and for 60 seconds | Absent-worker test with a valid code |
| Code guessing | Script tries many codes | 5 attempts per minute per person, 1 in 500,000 chance per try | Rate-limit test |
| Survey-gate bypass | Worker holds slots to avoid the survey | Hold never lifts the gate; one hold at a time, 3 a day, only within 72 hours | Hold-then-claim test |
| Claim bots | Script claims slots the moment they open | App Check, transactions, caps, per-person rate limit | Load test with concurrent claims |
| Tampered requests | Browser sends a fake assignee or hours | No browser writes; schema validation; IDs resolved on the server | Fuzz tests on every function |
| Removed user keeps access | ISA dropped from roster is still signed in | Refresh tokens revoked; revocation checked in every function; reads end within 1 hour; future slots released | Remove-then-act test |
| Malicious import file | Spreadsheet with formulas or huge size | Parsed as values only; size and row limits; private storage | Malformed-file tests |
| Notification leak | Email shows someone else's data | Templates get only the recipient's own data; no student names stored | Template tests |
| Rating retaliation | ISA sees which professor rated them low | Feedback view hides rater ID (for single-host exams the professor is still identifiable); disputes go to the admin | Feedback read tests |
| Insider misuse | Platform staff browse a university's data | No standing access; support access only with the university's approval, time-limited and audited | Quarterly access review |
| Denial of service | Request flood at slot opening | CDN, rate limits, function concurrency limits, budget alerts | Load test |
| Lost data | Bad migration or accidental delete | Daily backups, tested restore, reversible migrations, retention job only | Restore drill before launch |

## Decision records

Ten technical decisions are fixed by this pack; changing any of them later needs a new decision record.

| # | Decision | Alternatives considered | Why |
| --- | --- | --- | --- |
| 1 | Firebase (Firestore, Functions, Hosting, Identity Platform) | AWS, Supabase (Postgres) | Requested by CEO; transactions, real-time updates, SSO tenants and hosting in one place; small team |
| 2 | All writes through Cloud Functions | Direct browser writes guarded by rules | Rules alone cannot check caps, conflicts and hour limits across records |
| 3 | Tenant = path prefix + Identity Platform tenant | Single shared user pool | Strongest separation between universities and simplest rules |
| 4 | One record per slot | A counter on the event | Claims for different slots never block each other; each slot has its own history |
| 5 | Durations in minutes, times in UTC | Hours, local times | No rounding or daylight-saving errors |
| 6 | Outbox for notifications | Sending inside each function | Retries, batching and no lost messages when a provider fails |
| 7 | TypeScript monorepo (web, packs, engines, platform) | Separate repos | Shared types, one CI, enforced dependency direction |
| 8 | React + Vite PWA frontend | Next.js, native apps | Static hosting, installable for push, no server rendering needed |
| 9 | One booking record and one weekly ledger per person, read and written in every claim | Querying a person's slots inside the transaction; per-unit ledgers | Queries in a transaction don't lock future matches, so caps and conflicts could be bypassed; hour limits apply across all departments |
| 10 | Split documents by reader (public slot vs private assignment, org vs public profile, responses vs feedback view) | Field-level hiding in rules | Firestore rules can only allow or deny whole documents |

## Repo, CI and environments

One GitHub monorepo, a protected main branch, and three environments; nothing reaches production without passing every check and a review.

```
apps/web/                 app shell and screens (React + Vite PWA)
packs/proctoring/         proctoring settings, rules, screens, copy
engines/<name>/           one folder per engine, index.ts is the only public file
apps/functions/           Cloud Functions entry points: callables and jobs (decision T-15)
platform/firebase/        config, security rules, indexes, emulator config, thin adapters
tools/                    lint rules, scripts, test data generators
docs/decisions/           decision records
```

**Checks on every pull request**

1. Type check (TypeScript strict).
2. Lint, including max 200 lines per file, max 40 lines per function, and import-direction rules (packs → engines → platform only).
3. Unit tests, with at least 90% coverage on engines.
4. Integration tests on the Firebase emulators, including all security-rule tests.
5. Accessibility checks on every screen.
6. Dependency and secret scanning.
7. An approved review from a verifier.

| Environment | Data | Deploys |
| --- | --- | --- |
| Local | Emulators with generated test data | On demand |
| Staging | Separate Firebase project, fake universities only | Automatically after merge to main |
| Production | Real universities | Manually, after CEO approval on staging |

**Load tests (Phase 3 gate)**

- 5,000 workers claiming at once across 200 exams: zero double bookings, zero cap violations, 95% of claims confirmed in under 1 second.
- 300 workers racing for one exam's last slots: correct winners, `BUSY_RETRY` rate under 1%.
- Slot opening for a full midterm week at the largest expected university: every digest sent within 10 minutes.
- No counter on any event document is written during claims, so one popular exam never becomes a hot spot.

What I need to start Phase 2: a GitHub repository connected to this session, and two Firebase projects (staging and production) on the Blaze plan with billing alerts set.

## Privacy and operations controls

These controls cover rules from the rules catalog (`docs/rules/rules.yaml`) that the sections above did not yet design.

| Rule | Control |
| --- | --- |
| R-HRS-018, R-PRV-004: no visa or immigration status | No field, form or import column for it exists. The Import engine rejects any column whose header matches visa, immigration, citizenship or residency terms, and shows why. |
| R-SRV-032: no student-identifying data in reports (decision P-26) | No incident-report field in release 1: a seat number with exam, room and date could identify a student. Surveys link to the university's academic integrity process. Every free-text field (survey comments, exam notes, over-20 reasons) shows "Do not enter student names, IDs, seat numbers or grades", is limited to 280 characters, and is checked for ID-like numbers and name patterns before saving. |
| R-PRV-011: data only used to run the service | Written into the data agreement and the privacy policy. No analytics or AI service receives customer data; product analytics are aggregate counts per organization only. |
| R-PRV-014: secrets never logged | A structured logger with an allow-list of fields; check-in codes, tokens, HMAC keys and calendar tokens are never passed to it; CI test scans log output from the test suite for code-like and token-like strings. |
| R-IMP-018: idempotent re-import | Records are matched on natural keys (term + classNbr + section for offerings, emailLower for people, person + source + pattern for busy blocks). A re-import updates in place and reports added, changed and removed rows before commit. |
| R-SEC-038: feature flags | `orgs/{o}/flags/current` (server-only) lists enabled features per organization; functions and screens check it. Default off for new features. |
| R-SEC-042: monitoring | Cloud Logging and Error Reporting with alerts on error rate, p95 latency above 1 s for claims, failed outbox sends, job misses, and daily cost per organization above its budget. |
| R-SEC-043, R-PRV-015: US data region | Firestore, Functions and Storage in a US multi-region (nam5) or a single US region; no deployment outside the US until a legal review approves it. |
| R-PRV-016: incident plan | A written incident runbook in the repo with roles, a 24-hour internal assessment target and the strictest applicable notification deadline; tested once before launch. |
| R-PRV-017: agreements before production | An organization cannot be switched to production status until its data agreement date and HECVAT reference are recorded on the org record by the platform owner. |
| R-SRV-031, R-SRV-033: no automatic penalties | The score is read-only information: no function uses it to block, rank or prioritise claims in release 1. A test asserts claim eligibility never reads the score. |
| R-SRV-004: professors never blocked | Host functions never check pending surveys; a test asserts it. |

## Verification record

Two independent verifiers reviewed draft rev 16 on 2026-12-15 and found 41 issues. All are fixed. Rounds 2 and 3 re-checked the fixes; round 3 approved after one last fix, which is applied.

| Round | Verifier | Scope | Result |
| --- | --- | --- | --- |
| 1 | A — Claude Opus 5.5, fresh session | Architecture and security | 18 findings (5 critical, 9 major, 4 minor). Verdict: needs rework |
| 1 | B — Claude Sonnet 5.5, fresh session | Every Plan & Spec rule against this design | 18 missing rules, 5 contradictions. Verdict: not ready |
| 2 | A — re-check of critical fixes | Data model, claims, rules, ownership, survey hold | 8 resolved, 4 partly or not; 8 new issues (4 major), all fixed. Round 3: all resolved, one more fix applied. Verdict: approve |

**Critical findings and fixes**

| Finding (Verifier A) | Fix |
| --- | --- |
| Caps and conflicts could not be enforced inside the claim transaction | Per-person booking record read and written in every claim (data model, flow 4, decision 9) |
| Hour limits counted per department instead of per person | Ledger moved under the person, org-level soft and hard limits |
| Field-level read rules impossible in Firestore; no person ID in token | Split documents by reader; `pid` claim; `hostIds` copied onto records (decision 10, security model) |
| Functions trusted browser IDs and checked roles only | Full paths on every call, ownership check on host actions |
| Survey hold could bypass the survey gate | Hold never lifts the gate; limits on holds (flow 6) |

**Other fixes**

- Durability: audit, domain events and outbox written in the same transaction; deterministic IDs and leases make jobs and sending safe to repeat.
- Missing data: enrollments, busy blocks per person, pending surveys, drops, disputes, extra slots, short notice, no-exams flag, notification preferences, calendar feed token.
- Missing flows and jobs: admin change after lock, roster removal, exam and survey reminders, weekly summary per time zone, retention, organization export and delete.
- Missing API: busy blocks, allocations, disputes, preferences, unit and admin setup, over-cap and no-exams reports.
- Sign-in: stable SSO attribute, immediate lock-out of removed users, compact claims, admin MFA, session expiry.
- Contradictions resolved: short-notice exams open at once; code valid for its 60-second window plus 10 seconds of grace (not a full extra window); the survey gate is off after the worker's last exam of the term; holds only for exams within 72 hours; check-in ends when the exam ends.
- Load tests and scale targets added to the CI section.

**Open:** none. The check-in question was decided by the CEO on 2026-12-15: each ISA gets a personal code from the professor in person (flow 7).

## Decisions needed from the CEO

- [x] Approve this design pack after verification (the Phase 1 gate).
- [ ] Create and connect the GitHub repository.
- [ ] Create the staging and production Firebase projects and set a monthly budget alert.
- [ ] Confirm decision 8: a web app (installable on phones) rather than native iOS and Android apps for the first release.
- [ ] Check-in proof: decided, a personal code per ISA handed out by the professor in person.
