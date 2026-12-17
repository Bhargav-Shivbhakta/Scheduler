# T2-014 — Access windows for workers, and temporary proctors

- **Owner:** CTO (spec)
- **Builder:** Development team (Claude Sonnet), on `phase2/t2-014-access-windows`
- **Verifier:** fresh Opus session. The task covers sign-in, tenant isolation and roles, which are security-critical.
- **Legal:** pre-review of this spec (P-49 asks for it), then a full review. This task is a precondition for any org going `active` (Legal T2-009 L-7).
- **Status:** specified 2026-12-17; Legal's pre-review (`docs/legal/reviews/2026-12-17-T2-014-015-016-spec-prereview.md`) folded in 2026-12-17 (T-72). T2-009 Import has merged. L14-3 must be built before testers are invited.

## Goal

Every worker membership has an access window: a start and an end (P-49).

- **Regular ISAs.** Each term's roster import applies the end date the department set for that term.
- **Temporary proctors.** HR hires them; the platform does not (P-38). A coordinator then adds each one with a start date and an end date no more than 12 months away. The end date can be extended.
- **Before the end.** The worker and the coordinator are told 7 days ahead. The worker cannot claim past the end.
- **At the end.** The worker role closes by itself. Later slots are released and re-offered. Devices and the calendar feed are revoked when nothing else is open. Nothing is deleted, and access can be re-opened.

## Sources

- **Decisions:** P-38, P-44, P-49, P-56 (5), P-64 (staging testers), P-65 (trial), T-72, T-54, T-61, T-62, T-64
- **Feature register:** section 16 (TP-01..TP-13), and IM-18 in the Top 25 list
- **Code:**
  - `engines/identity`: `close-role.ts` `closeMembership`, `membership-event.ts`, `removal.ts`, `session.ts`, `signin.ts`, `roster.ts`
  - `engines/import`: `preflight.ts` (term `startsOn`/`endsOn`), `commit-roster.ts`, `commit-removal.ts`
  - `engines/booking`: the `remove-person.ts` consumer `losesWorkerRole`, `eligibility.ts`, `claim.ts`
  - `engines/notifications`: `removal_notice`, `shift_released`, `host_slot_reopened`, feed and devices
  - `engines/rules`: eligibility
- **Rules:** R-ACC-001, 010–013, 016, 017; R-IMP-021; R-NOT-021, 024; R-CLM eligibility
- **Checklist:** `docs/process/build-checklist.md`, every item (especially 2, 9, 12, 13, 24, 25, 28, 30, 31, 46, 54)

## Data

- **New field on the membership:** `workerAccess` = `{startsAt, endsAt, kind: 'term' | 'temporary', termIds: string[], setBy: 'import' | 'coordinator', noticeSentFor: string | null}`.
  - It is required on every membership whose `roles` contains `worker`. `parseMembership` rejects a worker membership that lacks it (checklist 24, RECORD_INVALID).
  - Host and admin roles have no window.
  - Only Identity writes it (R-ACC-017).
- **Instants come from org-zone dates.** `startsAt` is 00:00 org time on the start date. `endsAt` is 00:00 org time on the day after the end date, and is exclusive. So access ends at **23:59:59.999 org time** on the end date, worked out with IANA rules so it is DST-safe. Screens show it as "until 11:59 PM PST, Fri May 21" (T-69 confirms it).
- **New field on the unit-term:** `workerAccessEndsOn`, at `orgs/{o}/units/{u}/terms/{termId}`.
  - Set by the unit admin. Never defaulted in code (checklist 2).
  - The setup screen pre-fills it with the term's `endsOn`, and the admin confirms it.
  - It must be on or after the last day of any event in that unit and term, so finals are covered (IM-18), and no later than `endsOn` + 60 days.
  - The +60-day ceiling is a **CEO to decide** number. Legal accepts any ceiling up to 60 days and prefers 30 (L14-6).
- **Migration.** Existing worker memberships get `workerAccess` from the latest term roster they appear on. Where there is none, the migration refuses that row and lists it for the CTO; it never guesses.

## Exact behaviour

1. **Import applies the term end (P-49 (1)).**
   - A roster commit is refused with `ACCESS_END_UNSET` while the term's `workerAccessEndsOn` is unset.
   - Each worker on the roster gets `endsAt` = the later of the current `endsAt` and this term's end, and `termIds` gains the term. A worker on a Fall and a Spring roster therefore keeps the Spring end.
   - Their `startsAt` stays as it is. A new worker gets the commit time.
   - A roster removal still closes the role, as in R-IMP-021.
   - Changing `workerAccessEndsOn` later re-applies it to that term's workers, in pages of 100, and is audited. A shorter end on a worker who has no later term behaves like an early end (step 4).
2. **Adding a temporary proctor (P-49 (2), (3), (6)).** `access.addTemporary(ctx, unitPath, {email, startsOn, endsOn, gradingMinutesPerWeek, hrHireConfirmed: true})`.
   - **Who.** Unit admin (department coordinator) of that unit only. Org admin is not included, for least access (**CTO to confirm**). Professors, workers and anyone else are refused with `NOT_AUTHORIZED`.
   - **Email.**
     - It must be in the org's allowed SSO domains (SDSU accounts only; on staging, the P-64 tester allow-list) and is lowercased.
     - Any other domain is refused with `EMAIL_DOMAIN_NOT_ALLOWED`. The error never says whether the person already exists (checklist 46).
     - An email that already holds an open worker membership in this unit is refused with `ALREADY_A_WORKER`. The caller is a unit admin of that unit, so this tells them nothing new.
   - **Dates.**
     - `startsOn` must be today or later in the org zone, and no more than 90 days ahead.
     - `endsOn` must be on or after `startsOn`, and on or before `startsOn` + 12 calendar months, using the same day of the month. If that day does not exist, the last day of the month is used, so 31 Jan gives 30 or 31 Dec of the same year.
   - **Grading minutes.** `gradingMinutesPerWeek` is required, with 0 allowed. Hours has no default (R-HRS-046).
   - **HR hires, not the app (L14-1).** The form requires the checkbox `admin.temp.hrAttest`: "I confirm SDSU HR has already hired this person to work as an ISA in {unit} for these dates. {product} doesn't hire." The callable takes `hrHireConfirmed: true` and refuses without it. Only the yes and the time are stored, in the `access.temporaryAdded` audit entry. No hire date, job code, pay rate, employee ID or HR document is accepted.
   - **Not-enrolled check (P-49 (3), L14-2).** At first sign-in, before any claim, the temporary proctor answers `temp.enrollment.ask` for the unit's offerings in the current term (the same course list Import uses): "Are you enrolled in any of these courses this term? You won't be offered shifts in a course you're taking. Only a yes or no is kept, and nobody in the app sees it." · button "None of these".
     - Only a yes/no match per offering is stored, as Import's enrollment-match record (category `enrollment`). Courses outside the app are never asked for.
     - Until they answer, every claim is refused with `ENROLLMENT_UNANSWERED`. The coordinator never enters or sees it.
     - The P-42 per-course 'I'm not enrolled' confirmation still applies.
   - **Trial orgs (L14-3, L3-14).** In a `kind: 'trial'` org, `access.addTemporary`, `extend`, `endEarly` and `reopen` refuse with `NOT_AUTHORIZED`, and the screen shows `admin.temp.trialOff`. Testers' access follows `trialEndsAt` (T2-017).
   - **Write.**
     - One Identity transaction creates or updates the person and the membership. The membership gets `roles: ['worker']`, `workerAccess.kind: 'temporary'` and `setBy: 'coordinator'`.
     - The transaction writes the audit entry `access.temporaryAdded`, which carries the dates and the unit, never the email in clear. It emits the typed `membership.changed` with `previousRoles` (T-62).
   - **Limit.** At most 50 adds a day per coordinator (TP-11). Past that the add is refused with `RATE_LIMITED`.
   - **Welcome notice (L14-7).** On `startsAt`, an hourly job queues the required notice `access.welcome`: "Your ISA access for {unit} in {product} is open from {startDate} until 11:59 PM {TZ} on {endDate}. Sign in with your @sdsu.edu email. Read how {product} uses your information: {privacyLink}."
3. **Extending (P-49 (2), (5)).** `access.extend(ctx, membershipPath, newEndsOn, reasonCode)`.
   - Unit admin of that unit only. This works for any worker membership, temporary or term.
   - `newEndsOn` must be later than the current end and on or before today + 12 months (**CTO to confirm**: each extension counts from today, not from the first start).
   - Fixed reason codes: `more_exams`, `term_extended`, `dates_changed`, `correction` (L14-5; no `hr_extended`, R-PRV-004).
   - Clears `noticeSentFor`, so a new 7-day notice is due. Audited (`access.extended`, old and new dates). The worker gets `access.extended`: "Your ISA access to {unit} now lasts until 11:59 PM {TZ} on {date}."
4. **Early end.** `access.endEarly(ctx, membershipPath, newEndsOn, reasonCode)`, reason codes `dates_changed`, `no_longer_needed`, `correction` (L14-5; no `hr_ended`). The worker is never shown the reason. An early end is not discipline, and the labour packet says so.
   - `newEndsOn` may be today or later. Today means the access closes at the next run of the job.
   - Slots that start at or after the new `endsAt` are released **at once**, in the same transaction as the end change, through Booking's release port. They are re-offered with the normal fan-out, and the worker and host notices of step 6 go out (**CTO to confirm**: P-49 only says the release happens "at the end date").
   - A slot that has started is never touched (checklist 12).
   - The confirmation sheet uses `admin.temp.endEarlyConfirm`: "End {name}'s access on {date}? {n} shifts after that date will be released now and offered to other ISAs. {name} is told the new date, not the reason." Audited.
   - The worker gets `access.endedEarly`: "Your ISA access to {unit} now ends at 11:59 PM {TZ} on {date}. {n} shifts after that date were released and offered to other ISAs. Ask your department coordinator if you have questions."
5. **No claims after the end (P-49 (4)).**
   - Rules eligibility refuses with `ACCESS_ENDS` when the slot's **credited end** is after `endsAt`. This is TP-07: a shift must finish while access is still open. It is stricter than P-49's "starts after", so it is **CEO to decide**.
   - It refuses with `ACCESS_NOT_STARTED` when the credited start is before `startsAt`.
   - The same check applies to over-20 approvals, admin moves (with a reconfirm) and walk-in substitutes (T2-016).
   - Open-exam lists show these exams as "After your access ends ({date})".
6. **Seven-day notice (P-49 (4), TP-05).**
   - A daily job runs at 09:00 org time. It selects worker memberships whose end date is within the next 7 days and whose `noticeSentFor` differs from the current `endsAt`.
   - It queues a required notice to the worker: "Your ISA access for {unit} ends at 11:59 PM {TZ} on {date}. Ask your department coordinator if you need longer. To keep a copy of your records, download them from My hours before then."
   - It queues a required notice to the unit admins that names no worker: "{n} ISA accesses in {unit} end in the next 7 days. Open People to review them." (n = 1: "1 ISA access in {unit} ends in the next 7 days.")
   - It then sets `noticeSentFor`, so the notice goes once per end date.
   - An end set or changed to less than 7 days ahead queues the notice at once, in the same transaction.
   - An end that is extended and then shortened again gets a new notice.
7. **Automatic close at the end (P-49 (4)).**
   - **Exact instant.** Access stops at `endsAt` itself, by server time, before any job runs. `resolveSession`, `beforeSignIn`, the claims builder and every callable treat a worker role outside `[startsAt, endsAt)` as absent.
   - **The close job.** It runs every 15 minutes, finds memberships with `workerAccess.endsAt ≤ now`, and closes them through Identity's `closeMembership(role: 'worker', reason: 'access_ended')`.
     - That emits the typed `membership.changed` with `previousRoles` and the latest `termId`. Booking's existing `losesWorkerRole` consumer then releases every slot that has not started and writes `person.shiftsReleased`.
     - Notifications sends the worker's `removal_notice` as `access.ended`: "Your ISA access to {unit} in {product} ended at 11:59 PM {TZ} on {date}. Shifts after that date were released. Your records are kept under SDSU's rules. To get a copy or ask for a correction, write to your department coordinator or {PRIVACY_CONTACT}." It also sends `shift_released`, and the host notice for each released slot (the existing `host_slot_reopened`, with no name). Eligible workers get the normal re-offer.
     - The job pages 100 at a time, handles one membership per transaction, and catches each failure on its own (checklist 25). It retries after a crash through the removal plan (T-62, R-NOT-039).
   - **Last membership.** When this was the person's last open membership, Identity emits `person.removed` as in R-ACC-016. Its consumers revoke refresh tokens (R-ACC-012), delete devices, and revoke the calendar feed token (R-NOT-024). Next sign-in shows the records-only view for 30 days (step 8), then the P-44 "not registered" screen.
   - **Other roles.** A person who still holds host or admin roles keeps those and loses only the worker role.
8. **Data kept, and reopening (P-49 (5), TP-10).**
   - Nothing is deleted at expiry. Hours, attendance, audit and summaries stay under normal retention, and appear in summaries for the periods worked (R13-9).
   - **Records-only view (L14-4, adopted by the CTO, T-72).** For 30 days after `endsAt`, a person with no other open membership may sign in to a **records-only** view: My hours, their own records download and the contest form, nothing else (no claims, no feed, no devices, no notices except contest outcomes). Audited. After 30 days, the P-44 'not registered' screen, and records requests go to the coordinator or `{PRIVACY_CONTACT}`.
   - The person document of a temporary proctor follows retention category `people` like any ISA; the HR attestation is in the audit entry only (L14-8).
   - **Reopen.** `access.reopen(ctx, membershipPath, newEndsOn, reasonCode)`, by the unit admin only, within the same 12-month cap. It restores the worker role and a new window.
     - Released slots stay released, and nothing is restored automatically.
     - Devices and the feed must be registered again, and a new feed token is issued on request.
     - Audited. The worker gets `access.reopened`: "Your ISA access to {unit} is open again until 11:59 PM {TZ} on {date}. Shifts that were released aren't given back, but you can claim open ones."
9. **Start date in the future (TP-09).** Until `startsAt`, sign-in shows the same "not registered" screen as anyone else (P-44, checklist 46). Nothing reveals that an add is pending.

## Small behaviours

- **Expiry and timeouts**
  - Access ends at 23:59:59.999 org time on the end date, exclusive of `endsAt`.
  - The 7-day notice goes once per end date. The close job runs every 15 minutes, but access is refused at the exact instant even before the job runs.
  - Sessions are rechecked at every call, so access ends within one call, not one hour.
- **Empty states**
  - A term with no workers needs no end date until a roster is committed.
  - A coordinator with no temporary proctors sees "No temporary ISAs in {unit}."
  - A worker with no slots after the end gets the end notice only.
- **Loading, offline and error**
  - Every action needs a connection.
  - Errors use fixed codes: `ACCESS_END_UNSET`, `EMAIL_DOMAIN_NOT_ALLOWED`, `ALREADY_A_WORKER`, `DATE_OUT_OF_RANGE`, `ACCESS_ENDS`, `ACCESS_NOT_STARTED`, `RATE_LIMITED`, `VERSION_CONFLICT`, `ENROLLMENT_UNANSWERED`, `NOT_AUTHORIZED`. Each has the one sentence of Legal review §6.2, word for word (`ALREADY_A_WORKER` and `DUPLICATE_MEMBER` share the text "This person already has access in {unit}."; rename one code so they match).
  - Home and More show "Access until 11:59 PM {TZ}, {Ddd Mmm D}".
  - A failed close is retried and blocked after 3 failures with an ops alert that names no one. The T2-015 health check lists it.
- **Double taps, retries and two devices**
  - Add is idempotent on (unit, email): a retry with the same dates returns the same membership, and different dates give `ALREADY_A_WORKER`.
  - Extend, end-early and reopen take an expected membership `version`. A stale version gives `VERSION_CONFLICT` with the current dates.
  - When two coordinators act at once, one wins and the other gets the conflict.
- **Time zone and DST (P-56 (5))**
  - Every date is an org-zone calendar date. "Today" is the org zone's today, never the device's.
  - Tests cover an end date on the spring-forward day (2027-03-14) and the fall-back day (2027-11-07), with real lengths of 23 h and 25 h. They also cover a coordinator whose device is in another zone, a device clock 5 minutes off, and a leap-day start (2028-02-29 plus 12 months gives 2029-02-28).
  - The 7-day notice and the 09:00 job use the org zone.
- **Races**
  - A claim at `endsAt − 1 ms` succeeds only when its credited end is at or before `endsAt` (step 5). The eligibility check reads the membership inside the claim transaction.
  - A claim racing an early end: both transactions read the membership, so the claim is refused or released by the end, never kept.
  - The close job racing an extension: the job re-reads `endsAt` inside its transaction and skips a membership that was extended.
  - The close racing a roster re-import that extends: the later `endsAt` wins, and the job skips.
- **What each role sees**
  - The worker sees their own end date on Home and in More ("Access until …").
  - The coordinator (unit admin) sees the list of the unit's workers with their dates and kind, as an audited read.
  - Professors see nothing about access windows. A released slot reaches them only as the existing no-name notice.
  - The org admin sees counts only. The platform owner sees nothing.
- **Audited**
  - Every add, extend, early end, reopen, term end change, automatic close, notice queued and refusal (with its code).
  - Entries carry dates, codes and IDs. They never carry the email in clear (hashed, as Identity does today) and never carry courses.
- **Limits**
  - 50 adds a day per coordinator. End date at most 12 months away. Start at most 90 days ahead.
  - Jobs page 100 at a time and run at most 20 pages, then report that more is left. One membership per transaction.

## Security and privacy

- **FERPA and least access.** Access ends exactly when the department intended (Legal L-7). Reads of the worker list with dates are audited `school_official` disclosures.
- **Notices.** Coordinator notices name no worker (R-NOT-020).
- **Enrollment data.** A temporary proctor's own yes/no answers are enrollment matches, stored only under the person (R-PRV-012), in retention category `enrollment` (T-54). The coordinator never types or sees them (L14-2).
- **R-PRV.**
  - There is no field for employment status, visa or immigration status, or HR hire details (R-PRV-004). The platform records only that a coordinator added the person and confirmed HR hired them, yes only (P-38, L14-1). No reason code records employment status (L14-5).
  - No free text: reasons are codes.
  - Emails are never logged.
- **Sign-in.** SDSU domain only for now. A sign-in from any other domain gets the P-44 wrong-account screen. Accounts from other campuses are a later decision (P-49 (6)).
- **Union.** An access end or early end is not discipline. Release notices use the neutral §6.2 wording (`access.ended`, `access.endedEarly`) and give no reason. The labour packet has a T2-014 entry.

## Rule IDs

Add these rules (no existing rule changes meaning; R-ACC-010 stays):

| Rule | What it says | Source |
| --- | --- | --- |
| R-ACC-030 | Every worker membership has a required `workerAccess` window | P-49 |
| R-ACC-031 | A roster commit is refused without the term's access end, and applies the later end | P-49 (1) |
| R-ACC-032 | Temporary add: unit admin only; allowed domain; end ≤ start + 12 months; no professor path | P-49 (2), (6) |
| R-ACC-033 | Extend, end-early and reopen are unit admin only, capped at 12 months, with fixed reasons, and audited | P-49 (2), (5) |
| R-ACC-034 | A worker role outside its window is absent at the exact instant in sign-in, claims and every function | P-49 (4) |
| R-ACC-035 | The automatic close goes through Identity with `previousRoles` and releases slots that have not started | P-49 (4), T-62 |
| R-ACC-036 | Nothing is deleted at expiry; reopening restores access only | P-49 (5) |
| R-CLM-039 | A claim is refused when its credited window falls outside the access window | P-49 (4); TP-07, CEO to decide |
| R-NOT-050 | The 7-day notice goes once per end date, at once when less than 7 days are left, and names no worker to coordinators | P-49 (4) |
| R-ACC-037 | Temporary add needs the HR attestation; the worker answers the enrollment question before any claim; trial orgs refuse temporary access | L14-1, L14-2, L14-3 |
| R-ACC-038 | 30-day records-only view after the end for a person with no other open membership | L14-4 |
| R-NOT-051 | At the end, the worker, the hosts of released slots and eligible workers are notified; the feed and devices are revoked when no membership is left | P-49 (4) |

## Tests (tagged)

1. `[R-ACC-030]` A worker membership without the window is rejected, and the migration refuses rows it cannot fill.
2. `[R-ACC-031]` A commit with no term end is refused. Fall then Spring keeps the later end. A term end change re-applies to the term's workers.
3. `[R-ACC-032]` Refusals:
   - a professor, a worker, an org admin and another unit's admin;
   - a wrong domain, with the same reply for an existing and a new person;
   - an end 12 months + 1 day away;
   - the 31 Jan case and the leap-day case;
   - a missing grading value;
   - a missing `hrHireConfirmed`, and an extra HR field (`[R-ACC-037]`);
   - `extend` with `hr_extended` and `endEarly` with `hr_ended` (codes no longer exist);
   - the 51st add in a day.
4. `[R-ACC-033]` Extend clears the notice marker. Early end releases slots that have not started and keeps a slot that has started. A stale version conflicts. Reopen leaves released slots released.
5. `[R-ACC-034]` A call at `endsAt − 1 ms` is accepted and one at `endsAt` is refused, before the job runs. A start in the future gives the not-registered reply with the same response as an unknown account (checklist 46).
6. `[R-ACC-035]` The real Identity event is fed to Booking's real consumer (checklist 26), and the release is retried after a mid-run failure (checklist 31). A poisoned membership does not stop the rest of the run.
7. `[R-CLM-039]` A credited end exactly at `endsAt` is allowed and 1 minute later is refused. This holds for over-20 approval and admin moves too.
8. `[R-NOT-050]` / `[R-NOT-051]` One notice per end date, an immediate notice when under 7 days are left, the DST days, and coordinator text with no name. After the end, devices and the feed are revoked only when no membership is left.
9. `[R-ACC-036]` After expiry, hours, attendance and audit records are all still present, and summaries still list the worked periods.
10. `[R-ACC-037]` A claim before the enrollment answer gives `ENROLLMENT_UNANSWERED`; only yes/no matches are stored; the coordinator's read has no enrollment field; in a trial org, add, extend, end-early and reopen give `NOT_AUTHORIZED`.
11. `[R-ACC-038]` Day 29 after the end: records-only view with no claims, feed or devices; day 31: the not-registered screen; a person with another open membership is unaffected.

## Legal required changes (folded)

From `docs/legal/reviews/2026-12-17-T2-014-015-016-spec-prereview.md`, folded 2026-12-17 (T-72):
- **Medium:** L14-1 (step 2, HR attestation); L14-2 (step 2, enrollment answered by the ISA; removes the CEO-to-decide item); L14-3 (step 2, trial orgs); L14-4 (step 8, Legal's records-only view adopted); L14-5 (steps 3–4, reason codes and confirm sheet).
- **Low:** L14-6 noted at the ceiling (still CEO to decide); L14-7 (welcome copy); L14-8 (retention line).
- Copy: review §6.2, word for word.

## Done when

- `pnpm check` and CI are green. Engine coverage is at least 90%. Every new rule has a tagged test.
- Every Small behaviour above has a test, and the verifier checked each one.
- The Legal pre-review is folded in, and the full review is recorded with no open High.
- A fresh Opus verifier approves. The verification is recorded in `docs/verification/`.
- Rows TP-05, TP-06, TP-07, TP-09, TP-10 and TP-11 of the feature register cite their decisions. HANDOFF (the L-7 precondition is cleared) and CHANGELOG are updated.
