# Legal review as built — T2-014 worker access windows and temporary proctors — 2026-12-17

Reviewer: Legal team (Claude Opus, fresh session). **This is not legal advice.** It spots issues
and prepares questions for a human lawyer (decision T-14).

**Verdict: No open High. May merge after the Opus verifier approves. LB-1 and LB-3 must be fixed
before any org goes `active`. LB-2 must be fixed before testers are invited.** The copy rulings in
section 4 replace the two provisional error sentences.

## 1. Scope

PR #19, branch `phase2/t2-014-access-windows` at `27ee98b`, read in a fresh worktree. No code was
changed. Read: the pre-review `2026-12-17-T2-014-015-016-spec-prereview.md` (L14-1 to L14-8,
section 6.2), decisions P-38, P-49, P-68, T-74, the task spec, and the code in
`engines/identity/access-*.ts`, `session.ts`, `signin.ts`, `close-role.ts`,
`engines/booking/load.ts`, `remove-person.ts`, `removal-plan.ts`, `engines/notifications/`
(access copy, handlers, templates, render), `packs/proctoring/copy.ts`, `access-reasons.ts`, and
`apps/functions/src/access-*.ts` and `notifications-access-facts.ts`. Tests were read, not run.
Law was not re-checked on the web today.

Risk: **H** High (blocks merge), **M** Medium (*trial* = before testers are invited, otherwise
before any org goes `active`), **L** Low.

## 2. L14-1 to L14-5 as built

| Item | Built as written? | Evidence |
| --- | --- | --- |
| L14-1 HR-hired attestation | **Yes.** | `addTemporary` takes exactly `email, startsOn, endsOn, gradingMinutesPerWeek, hrHireConfirmed` (`exactInput`, any other key refused). `hrHireConfirmed !== true` is refused. The audit entry `access.temporaryAdded` holds `hrAttested: true`, dates, kind and unit, with its time; no email, no HR detail. Tests: missing, `false` and an extra field are refused. |
| L14-2 self-answered enrolment | **Yes, with one gap (LB-2).** | `access.answerEnrollment` takes only offering IDs of the unit's current-term offerings; anything else is refused. Only the yes matches are stored under the person (category `enrollment`), plus the booking record. The audit entry holds the term only, no courses. Claims are refused with `ENROLLMENT_UNANSWERED` until then. No coordinator path writes or reads it. Storing yes matches only is narrower than "yes/no per offering" and is accepted. |
| L14-3 off in the trial org | **Yes.** | `requireManage` refuses add, extend, end early and reopen in a `kind: 'trial'` org with `NOT_AUTHORIZED`; one tagged test covers all four. The screen line `admin.temp.trialOff` is T3-003 work. |
| L14-4 30-day records-only view | **Partly (LB-3).** | Sign-in and session give a records-only context with no unit roles for 30 days after an access end, and refuse it after a roster removal or when another membership is open. My hours (`readOwnWeek`) and the contest are by ownership, so they work. But devices, the calendar feed and notification preferences are not refused, and the records-only sign-in is not audited. |
| L14-5 neutral reason codes | **Yes.** | Extend and reopen: `more_work` (the pack maps `more_exams`), `term_extended`, `dates_changed`, `correction`. Early end: `dates_changed`, `no_longer_needed`, `correction`. `hr_extended`, `hr_ended` and free text are refused (tested). The reason is in the audit entry only. No notice payload, membership field or worker read carries it. |

## 3. Findings

| # | Risk | Area | Finding | Required change |
| --- | --- | --- | --- | --- |
| LB-1 | **M** | Extend and reopen ceiling (P-68, P-38) | The ceiling uses the org's "current term" = the earliest term whose `endsOn` is today or later (`access-source.ts` `currentTerm`). Once a term has ended, that is the **next** term. So (a) a temporary proctor whose access ended in Fall can be **reopened** through the end of Spring, without being added again and without the HR attestation. P-68 says they are "added again, after HR rehires them". (b) A regular ISA rostered for Fall only can be extended or reopened, during the Fall grace days or the break, to **Spring's end + 60 days**. That is a whole term the department never rostered them for, and the coordinator states nothing about a hire. That is the unpaid or unauthorised work P-38 and L14-1 guard against. | Anchor the ceiling to the membership's own window, not to today. **Temporary:** the last day of the term that contains the membership's `startsAt`. Reopen after that day is refused with `END_AFTER_TERM`, and the coordinator adds the person again with `hrHireConfirmed`. **Term:** the latest term in `workerAccess.termIds`, at its `endsOn` + 60 days (the same ceiling as `workerAccessEndsOn`). A later term comes only through that term's roster import. Tagged tests: a reopen in the break between terms, a Fall-only ISA extended in January, and the same ISA after a Spring roster commit (allowed). |
| LB-2 | **M** *trial* | Enrolment self-answer open to term workers | `accessAnswerEnrollment` checks only that the caller holds the worker role. It does not check that `workerAccess.kind === 'temporary'`. A **term** worker who has no booking record for the current term can answer "None of these". That creates the record and replaces Import's enrolment match with their own word until Import runs. They could then claim shifts in a course they are taking. Testers in the trial may be in exactly this state (T2-017 has not been built yet). | Refuse unless the caller's membership in that unit has `workerAccess.kind === 'temporary'` (`NOT_AUTHORIZED`). Tagged test: a term worker with no booking record is refused and nothing is written. |
| LB-3 | **M** | Records-only view is wider than L14-4 | A records-only context reaches `devices.register`, `calendar.rotateToken` and `prefs.update`. Those resolve the session but do not check `recordsOnly`. So a person whose devices and feed were revoked at the end (R-NOT-024) can register a device and get a new feed link again. L14-4 says "no feed, no devices". The spec also says the view is audited, but only the first-ever sign-in binding writes an entry. Spec test 11 ("no claims, feed or devices") is only half there. | Make one shared guard refuse a `recordsOnly` context with `NOT_AUTHORIZED` in every callable except own-record reads (My hours, `reports.myRecords` once built) and the contest. Audit the records-only sign-in (`identity.recordsOnlySignIn`, no email). Tagged tests for devices, feed and preferences. |
| LB-4 | L | Notice accuracy when nothing or not everything was released | (a) `access.ended` always says "Shifts after that date were released.", even when there were none (for example after an early end that already freed them). (b) `access.endedEarly` with n = 0 would read "0 shifts after that date were released…". (c) When the early-end release fails, the worker gets the `access.extended` sentence ("now lasts until"). For an early end, that reads as if the access got longer. | Copy in section 4.2. |
| LB-5 | L | Documents out of step with P-68 | The task spec (Goal, step 2 dates, step 3, step 8 reopen, Limits, R-ACC-032/033 rows) and the labour packet T2-014 entry still say "at most 12 months". CLAUDE.md asks for code and documents to agree. | Documentation team: spec and `rules.yaml` R-ACC-032 text say "no later than the current term's last day (P-68)". Labour packet, second sentence: "A coordinator may add an ISA whom HR has already hired, for the rest of the current term at most." Remove "(spec, not built)" from the heading once merged. |
| LB-6 | L | Test 9 (nothing deleted) only half proven | `access-close.test.ts` shows that the membership and its window are kept. No test shows that hours, attendance and audit records, and the summary rows for the period worked, are still there after the close. The code was read and deletes only device and feed tokens (intended, R-NOT-024), released future assignments (a release, not a record) and nothing else. | Add the tagged `[R-ACC-036]` test the spec lists. The verifier checks it. |
| LB-7 | L | Server fallback sentences | `ALREADY_A_WORKER` says "in this unit" and `ACCESS_END_UNSET` says "worker access", because engines use general words. Acceptable as server fallbacks. The screens (T3-003) must show the section 6.2 sentences. T3-003 A7's empty state "No temporary proctors in {unit}." must be "No temporary ISAs in {unit}." (6.2). | T3-003 copy table, and the Legal copy check after the screens are built. |

## 4. Copy

### 4.1 Checked word for word

Built and matching section 6.2 exactly (and tested in `packs/proctoring/copy.test.ts`):
`access.welcome`, the 7-day worker notice, the 7-day coordinator notice (many and one, no worker
named), `access.ended`, `access.endedEarly` (n ≥ 1, with "1 shift … was" and "{n} shifts …
were"), `access.extended`, `access.reopened`. Server sentences match for
`ENROLLMENT_UNANSWERED`, `RATE_LIMITED`, `VERSION_CONFLICT` and `EMAIL_DOMAIN_NOT_ALLOWED`. Push
and subject lines carry no name, dates or reasons. Screen-only copy (`admin.temp.hrAttest`,
`temp.enrollment.ask`, `admin.temp.trialOff`, `admin.temp.endEarlyConfirm`, Home/More, the
open-exam label and the empty state) has not been built yet. It will be checked with T3-003.

### 4.2 Final wording

**`DATE_OUT_OF_RANGE`** has a different sentence at each place it is thrown, because one sentence
cannot be true for all four:

| Where | Final text |
| --- | --- |
| Add | "Choose a start date between today and 90 days from now, and an end date on or after the start date." |
| Extend | "Choose an end date later than the current one." |
| End early | "Choose an end date from today on, earlier than the current end date." |
| Reopen | "Choose an end date from today on." |

**`END_AFTER_TERM`.** The error must carry the latest allowed date in its details, so the screen
can show it.

| Case | Final text |
| --- | --- |
| Temporary ISA | "Access can't go past the last day of the term, {date}." |
| Term ISA (after LB-1) | "Access can't go past {date}, the latest date allowed for this term." |
| No term set up | "There's no term set up for these dates yet, so access can't be set. Ask your organization's administrator." |

The engines keep general words: none of these sentences says ISA, exam or professor.

**LB-4 copy:**

- `access.ended`: replace "Shifts after that date were released." with "Any shifts after that
  date were released." The rest is unchanged.
- `access.endedEarly.none` (n = 0): "Your ISA access to {unit} now ends at 11:59 PM {TZ} on
  {date}. Ask your department coordinator if you have questions."
- `access.endedEarly.pending` (release failed; replaces the use of `access.extended`): "Your ISA
  access to {unit} now ends at 11:59 PM {TZ} on {date}. Any shifts after that date will be
  released and offered to other ISAs. Ask your department coordinator if you have questions."

## 5. Assessments asked for

**CTO ruling T-74 (2): regular ISAs may be extended or reopened up to term end + 60 days.**
Accepted as a number. It is within L14-6, and it matches the `workerAccessEndsOn` ceiling, so
extend cannot do more than the department could already set for the term. Legal still prefers
30 days (least access), and the number stays **CEO to decide** in the spec. It is accepted only
once it is anchored to the worker's own rostered term (LB-1). As built, "term" means "whatever
term is current today", and that lets access run into a term with no roster.

**End-of-access notices.** Wording is neutral, gives no reason, names no worker to coordinators
(count only, per unit) and no worker to professors (`host_slot_reopened` has no name). Every one is
`required`, and `access.ended` is `allowInactive`, so it reaches the person after the close. Dates
come from the membership at send time with the right PST or PDT abbreviation for the last
millisecond. `access.ended` and the welcome notice fail closed when `PRIVACY_CONTACT` or
`APP_BASE_URL` is unset. That is correct: a notice with no records route must not go out. The 7-day
notice is once per end date, at once when under 7 days are left, and again after an extend and
shorten. That meets P-49 (4) and R-NOT-050/051. The accuracy gaps are LB-4 only.

**Nothing deleted when access ends.** Confirmed in the code. The close goes through
`closeMembership`, which sets `active: false` and `endReason: 'access_ended'` and keeps the
membership and its window. It deletes no hours ledger, check-in, contest, enrolment match,
booking record, audit entry or summary. Early end does not void open over-20 requests; they are
decided against the window. Only device tokens and the feed link are deleted, through
`person.removed`, which is the intended revocation (R-NOT-024), not a records deletion. Reopen
restores the role and gives back no released slot. The proof test is LB-6.

## 6. Questions for the human lawyer

Still open from the pre-review: Q3 (is the coordinator's in-app HR confirmation enough?) and Q4
(is 30-day records-only access acceptable to SDSU?). No new questions.

## 7. Sources

P-38, P-49, P-68, T-74; pre-review L14-1 to L14-8 and section 6.2; 34 CFR 99.10, 99.20; 29 CFR
785.11–785.13. Not re-checked on the web today.
