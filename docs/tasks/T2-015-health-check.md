# T2-015 — Nightly health check

- **Owner:** CTO (spec)
- **Builder:** Development team (Claude Sonnet), on `phase2/t2-015-health-check`
- **Verifier:** fresh Opus session, because the check changes FERPA records (hours and attendance) automatically.
- **Legal:** pre-review of this spec, as P-63 requires, then a full review.
- **Status:** specified 2026-12-17. The build starts after T2-016 and T2-014 merge, because checks H-02 and H-11 to H-14 cover their states.

## Goal

Every night at 02:00 in each organization's time zone, one checker looks over the day's data (P-63).

- **Fixes on its own:** only what is deterministic, idempotent and audited, and never decides anything about a person.
- **Never fixes on its own:** anything else goes to the coordinator's **Needs attention** list, or to ops for system faults.
- **Nightly report:** what was checked, what was fixed (before and after) and what needs a person.
- **Alerts:** ops gets an alert when the same thing is fixed more than once a week, because that points to a bug.
- **Legal holds:** the checker never deletes anything under a legal hold.

## Sources

- **Decisions:** P-30, P-49, P-52, P-57, P-59, P-63, T-23, T-48, T-50, T-61, T-62, T-63, T-64
- **Existing sweepers** (`apps/functions/src`): `closeOutAttendance`, `sweepChanges`, `sweepLapsedHoldsJob`, `sweepOverCapJob`, `importSweep`, `importDueRemovals`, `importObjectHolds`, `outboxSender` parking and dead letters, `deviceCleanup`, `reportsExportCleanup`, Notifications retention, Booking `removalPlans`
- **Engines:** Audit `cleanHold`, `record`, and the disclosure records; Hours ledger; Booking records; Attendance
- **Checklist:** `docs/process/build-checklist.md`, every item (especially 8, 9, 25, 31, 32, 36, 37, 39, 40)

## How it relates to the existing sweepers (CTO to confirm)

The frequent sweepers stay as they are. They give minute-level repair, and the health check does not replace them.

The health check is the **backstop**:

- It calls the **same exported engine functions** the sweepers call, with no look-back limit. It never adds a second repair code path for the same fault.
- It adds detectors that no sweeper has, such as H-03 and H-04.
- Every fix it makes counts toward the repeat alert, because a sweeper should have caught the fault first.

A new engine `engines/health` holds the check registry, the run, the report and the attention list. It uses only the public `index.ts` of other engines, under the T-15 dependency direction.

## Exact behaviour

### Schedule (P-63, P-56 (5))

- **Trigger.** A Cloud Scheduler job runs every 15 minutes. For each org it starts a run when all of these hold:
  - local time is at or after 02:00;
  - local time is before 06:00;
  - no run exists for that local date (`orgs/{o}/healthRuns/{YYYY-MM-DD}`, created with create-only, so a second start does nothing).
- **Spring forward.** On the spring-forward day 02:00 does not exist, so the run starts at the first instant after it (03:00 PDT).
- **Fall back.** On the fall-back day 02:00 happens once, and the date marker stops a second run.
- **Missed run.** If 06:00 passes with no run, ops gets the alert `health.missed {orgId, date}`.
- **Isolation.** Each org runs in its own invocation, and each check in its own try (checklist 25). A failing check is recorded as `failed` and the other checks still run.
- **Scope.**
  - Records changed since the start of the last successful run, read by `updatedAt` with composite indexes, filtered before `limit` (checklist 37).
  - Plus every record still in a stuck or open state, of any age.
- **Paging.** Pages of 100, at most 50 pages per check per org. A check that hits the cap reports `truncated` and continues on the next run. Ops gets an alert after 2 nights truncated in a row.

### Checks

**A = auto-fix.** The fix is deterministic, idempotent and audited with before and after, and decides nothing about a person. **P = needs a person.** The checker lists the item for the coordinator, or for ops if it is a system fault, and changes nothing.

| ID | Looks for | A/P | What happens |
| --- | --- | --- | --- |
| H-01 | An over-20 hold or a pending request past its expiry that is still in place | A | Calls Booking `clearLapsedHold` or the over-cap expiry (`sweepOverCapJob`'s function), which ends it as `expired` and reopens the slot. Audited `slot.holdLapsed` (T-63). |
| H-02 | A slot still `assigned` after `checkInClosesAt`, missed by the close-out | A, but only when the rule is mechanical | Calls Attendance `closeOutAttendance` for that row only if check-in **ran**, no substitution is pending, the row is not `closeOutBlocked`, and the booking record matches. This applies the T2-016 rule exactly as the close-out would. Any other row goes to H-03. The check never chooses between present and no-show (**CTO to confirm** this reading of P-63). |
| H-03 | Slots with `closeOutBlocked`, or a booking record that disagrees with the slot's assignment | P (ops) | Ops item. The coordinator also gets an item when a worker's attendance is affected. |
| H-04 | A ledger week whose work entries do not match the person's claims | A, or P | A when the slot's private assignment and the booking record agree: Hours `rebuildWork(tx, personPath, weekKey, expected, deps)` rewrites only the work entries, including T2-016 `excluded` flags, never allocations or approval reductions. Audited `ledger.rebuilt` with minutes before and after. P (ops) when the sources disagree. |
| H-05 | A required notice that was never queued or failed for good, for a required-kind domain event from the last 7 days with no outbox message under its deterministic ID, or a message `failed` after its retries | A | Re-queues it under the same deterministic ID, so no duplicate is possible. The sender still checks the recipient at send time (R-NOT-021) and respects quiet hours. The check **never** queues competitive alerts or fan-outs, because those stay with the jobs system for fairness (R-NOT-026, R-NOT-038). |
| H-06 | A dead-lettered required notice, or a parked fan-out job | P (ops) | Ops item with the type and reason code, no payload (R-NOT-029). |
| H-07 | A calendar feed that is out of date: feeds are built on request, so this means a feed token whose person has no active membership | A | Revokes the token (R-NOT-024) and writes an audit entry (**CTO to confirm** this reading of "out of date"). |
| H-08 | An expired file that still exists: an import upload past 6 days, a summary CSV past 24 h, an expired export | A | Deletes it with a destruction record first (T-64 (4)). **Skips anything under a legal hold.** An unreadable hold counts as held (T-61). |
| H-09 | An event stuck in `changing` for more than 15 minutes | A | Calls `sweepStuckChanges`' engine function. |
| H-10 | A removal plan that stopped part-way (`removalPlans` with unfreed slots) | A | Resumes `releaseAllForPerson` (T-62 (3)). A plan blocked after 3 failures is P (ops). |
| H-11 | A worker membership past `workerAccess.endsAt` that is still open | A | Calls the T2-014 close function. |
| H-12 | A substitution past `expiresAt` still `pending` | A | Calls T2-016's expiry, which leaves the slot `unconfirmed` and lists it. It decides nothing. |
| H-13 | An exam with "Check-in not run" that is still unconfirmed at the end + 24 h (P-57, T-69) | P (coordinator) | Attention item "Confirm attendance for {course} {exam}". It never becomes a no-show. |
| H-14 | An `unconfirmed` slot after a declined or expired substitution | P (coordinator) | Attention item. |
| H-15 | A contest past its decide-by date | P (coordinator) | Attention item (Notifications already escalates, per T-58). |
| H-16 | A correction that put a week over the limit (P-52 `ledger.overLimitAfterCorrection`) | P (coordinator) | Information item. Nothing is changed. |
| H-17 | An over-20 request whose slot or event no longer matches (moved, cancelled, unclear) | P (coordinator) | Attention item. A mismatch between two records where it is unclear which is right is never auto-fixed. |
| H-18 | An offering with `hostsPending` that has events in the next 14 days | P (coordinator) | Attention item (R-IMP-025). |
| H-19 | An import job `failed`, or a unit blocked for removals | P (ops) | Ops item (T-61 (5)). |
| H-20 | An org or unit policy that is missing or invalid (time zone, `checkInWindow` ≠ 15, retention category unset, `workerAccessEndsOn` unset for a term with a roster) | P (ops) | Ops item. Nothing is defaulted (checklist 2). |
| H-21 | An outbox message, device record or finished job past its retention (30 or 60 days) | A | Calls the existing cleanup functions. Legal holds are respected (R-NOT-042). |

Every A fix:

- runs in one transaction per item;
- writes its audit entry with `actor: system` and `cause: health.{checkId}`, holding minutes, codes and paths only (checklist 18);
- records the fix in the run report.

When a fix cannot be applied, or finds a record it cannot read, the item becomes P (ops). The checker never guesses (checklist 32).

### Needs attention list (coordinator)

- **Storage.** `orgs/{o}/units/{u}/attention/{checkId}_{targetHash}`, with a deterministic ID, so seeing the same fault again only updates `lastSeenAt`.
- **Fields:** `kind` (the check ID), `targetPath`, `createdAt`, `lastSeenAt`, `status` (`open` or `resolved`), `resolvedAt`, `resolvedHow` (`condition_cleared` or `by_action`), and `category`. The category is the retention category of the record it points to (`attendance`, `hours`, `bookings`). There is no new category.
- **Resolving.** The item resolves itself on the next run once the condition has cleared, for example when a coordinator confirms attendance.
- **Reading.** Through the audited callable `health.attention(unitPath, page)`, for the unit admin of that unit only. Display names are shown, and each read writes a `school_official` disclosure naming the people listed (checklist 16). The list shows 50 items per page.
- **Notice.** When new items appear, one required daily notice goes to the unit admins: "{n} items in {unit} need your attention." It names no one and shows no hours (R-NOT-020).

### Ops report and alerts

- **The report.** `orgs/{o}/healthRuns/{date}` holds the start and end time, and for each check `{checked, fixed, needsPerson, skippedHeld, failed, truncated}`, plus the audit entry IDs of the fixes. It names no person and carries no hours.
- **Who reads it.** Ops reads the report through an ops function that returns counts only. The platform owner gets no FERPA data from it (R-ACC-002).
- **Repeat alert.**
  - Every fix updates `orgs/{o}/healthFixes/{checkId}_{targetHash}` with the fix times of the last 7 days.
  - A second fix of the same target within a rolling 7 days raises the ops alert `health.repeatFix {orgId, checkId, count}`.
  - The same check fixing anything on 3 or more of the last 7 nights also raises `health.repeatCheck` (**CTO to confirm** this second trigger).
- **Alert content.** Alerts carry no person and no payload.

### Visibility to the ISA (P-63, Legal)

When an A fix changes an ISA's own hours or attendance values (H-02, H-04, and H-01 when it frees their hold):

- the change appears in that ISA's `reports.myRecords` history as "Corrected by an automatic check on {date}", with the before and after minutes or status;
- the ISA gets one required notice with no content: "A record of yours was corrected. Open My hours." This is **CTO to confirm**, and Legal sets the wording.

A no-show recorded through H-02 sends the same notice and contest route as the normal close-out.

## Small behaviours

- **Expiry and timeouts.**
  - A run that has not finished within 50 minutes stops at a page boundary and reports `truncated`.
  - The run marker is create-only.
  - An attention item older than 30 days is still shown, labelled "Open since {date}".
- **Empty states.**
  - A night with nothing to fix still writes a report with zero counts.
  - A coordinator with no items sees "Nothing needs your attention."
  - An org that is `pending` is skipped and recorded as `skipped_inactive`.
- **Offline and error states.**
  - A check that throws is recorded as `failed` and alerted, and the others continue.
  - A platform outage at 02:00 is caught up until 06:00, after which the `health.missed` alert fires.
  - An unreadable legal hold skips every deletion for that org and sends one ops alert.
- **Double taps and retries.**
  - Each fix is idempotent, because it calls an idempotent engine function and the attention IDs are deterministic.
  - A crash part-way through is resumed by the next 15-minute tick. The run saves its plan and marks each check as it goes (checklist 31). The repeat counter counts one fix per target per run.
- **Two devices.** Two coordinators resolving the same item: the underlying action has its own version check, and the item resolves on the next run.
- **Time zone and DST.**
  - The run uses the org zone.
  - The "day" covered is the time since the last run in UTC, so a 23-hour or 25-hour day loses or repeats nothing.
  - Tests cover 2027-03-14 and 2027-11-07 in America/Los_Angeles, an org in another zone, and a midnight-crossing exam.
- **Races.**
  - Each fix re-reads its target inside its own transaction and does nothing if the condition has already cleared, for example because a sweeper fixed it a moment earlier.
  - The run never holds a lock across items.
  - When a fix races a user action, the user's action wins, and the fix is skipped and counted as `cleared`.
- **What each role sees.**
  - ISA: only their own corrected records.
  - Coordinator: their own unit's attention items.
  - Org admin: counts per unit.
  - Ops and platform owner: counts and codes only.
  - Hosts see nothing from the health check.
- **Audit.** Every fix, every attention item created or resolved, every read of the list, and every skip because of a hold. Each run writes `health.runStarted` and `health.runFinished`.
- **Limits.**
  - 100 per page, 50 pages per check, 21 checks.
  - At most 500 attention items per unit. More than that raises an ops alert and the list is never cut short silently.
  - Repeat window: 7 days.

## Security and privacy

- **FERPA.** Automatic changes to hours and attendance are audited with their before and after values, and are visible to the ISA. Reads of the attention list are audited disclosures.
- **Least access.** The checker runs as `system` and reads only what each check needs, through each engine's public functions. It never lists people across units for a coordinator (checklist 33).
- **Legal holds.** Nothing under a hold is deleted, whether by H-08, H-21 or a GCS lifecycle rule (checklist 39).
- **R-PRV.** No free text anywhere. Reason codes are the check IDs. Reports and alerts carry no names, emails, hours or codes (R-PRV-014).
- **P-30 and union.** The checker never decides a no-show against present, an over-20 outcome, eligibility, or anything that would feed a score. Lateness is not checked or used. Labor relations gets a short section in the packet, because automatic corrections touch hours records.

## Rule IDs

New area **HLT** (health check), added to `docs/rules/README.md` (**CTO to confirm** the new area code).

| Rule | Says | Decision |
| --- | --- | --- |
| R-HLT-001 | One run per org per local date, starting at the first instant at or after 02:00 org time, with catch-up until 06:00 and then an alert | P-63 |
| R-HLT-002 | An auto-fix only calls an existing idempotent engine function, is audited with before and after, and decides nothing about a person | P-63 |
| R-HLT-003 | H-02 applies the close-out rule only to mechanical rows; anything else is listed | P-63, P-57 |
| R-HLT-004 | A ledger rebuild changes only work entries, and only when claim sources agree | P-63 |
| R-HLT-005 | A re-queued notice keeps its deterministic ID, and competitive alerts are never re-queued | P-63, R-NOT-026 |
| R-HLT-006 | Nothing under a legal hold is deleted; an unreadable hold counts as held | P-63, T-61 |
| R-HLT-007 | Attention items are per unit, deterministic and self-resolving; reads are audited; notices name no one | P-63 |
| R-HLT-008 | The run report and alerts carry counts and codes only | P-63 |
| R-HLT-009 | A repeat fix within 7 days raises an ops alert | P-63 |
| R-HLT-010 | An ISA sees each automatic change to their records | P-63 |
| R-HLT-011 | One failing check or org never stops the others | P-63, checklist 25 |

## Tests (tagged)

1. `[R-HLT-001]`
   - Normal night.
   - Spring forward: starts 03:00 PDT.
   - Fall back: runs once.
   - Outage until 05:59: runs. Outage until 06:00: alert.
   - Two ticks race: one run.
2. `[R-HLT-002]` / `[R-HLT-011]` For each A check:
   - a seeded fault is fixed once;
   - a second run changes nothing;
   - the audit entry carries before and after;
   - a poisoned item does not stop the rest;
   - a crash mid-run resumes and reports the whole outcome (checklist 31).
3. `[R-HLT-003]` These H-02 rows are listed, never closed out:
   - check-in not run;
   - substitution pending;
   - `closeOutBlocked`;
   - booking mismatch.
4. `[R-HLT-004]`
   - Ledger missing an entry: rebuilt.
   - Ledger with an extra entry: rebuilt.
   - Excluded flag wrong: rebuilt.
   - Assignment and booking record disagree: P, ledger untouched.
   - Allocations and approval reductions: never changed.
5. `[R-HLT-005]`
   - Missing required notice: queued once.
   - Sender raced it: no duplicate.
   - A former member gets nothing (R-NOT-021).
   - A competitive alert is never queued.
6. `[R-HLT-006]`
   - Held import file: kept.
   - Held CSV: kept.
   - Unreadable hold: nothing deleted, one alert.
   - Destruction record written before each delete.
7. `[R-HLT-007]`
   - Same fault two nights: one item.
   - Condition cleared: resolved.
   - Another unit's admin: refused.
   - Disclosure written.
   - Notice text names no one.
8. `[R-HLT-008]` / `[R-HLT-009]`
   - The report and alerts contain no person ID, email or minutes (deny-list scan).
   - Second fix in 7 days: alert.
   - Fix on day 8: no alert.
9. `[R-HLT-010]`
   - A rebuild that changes minutes shows in `myRecords` and sends one notice.
   - A fix that changes no value sends nothing.

## Done when

- `pnpm check` and CI are green, and engine coverage is at least 90%.
- Every Small behaviour above has a test that the verifier has checked.
- The Legal pre-review is folded in, the full review is recorded with no open High, and the labor-relations packet section is added.
- A fresh Opus verifier approves, and the result is recorded in `docs/verification/`.
- `docs/runbooks/health-check.md` explains how ops reads the report and acts on each P (ops) item.
- HANDOFF and CHANGELOG are updated.
