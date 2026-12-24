# T2-018 — Server reads the coordinator and admin screens need

- **Owner:** CTO. **Build:** Sonnet. **Verify:** Opus (FERPA reads, role checks).
- **Status:** specified 2026-12-17 (decision T-88). Legal pre-review `docs/legal/reviews/2026-12-17-T2-018-spec-prereview.md` folded in 2026-12-17 (all of L18-1..13 accepted by the CTO). Where this spec and the review differ, the review's exact wording wins.
- **Why:** T3-003 (PR #23) built the coordinator and admin screens. Some of the data they need is not served by any callable yet. Without it the coordinator cannot approve an over-20 request in the trial (Approve stays disabled), and the screens fall back to mock data. This task closes those gaps on the server.
- **Rule IDs:** block R-API-030..049 (no other branch uses it).

## What to build

All are callables in `apps/functions`, each with a Hosting `/api/<id>` rewrite (`no-store`), the web HTTP adapter entry already typed in T3-003 (`apps/web/src/api/types-admin*.ts`) and a mock that matches the server exactly. Every one:

- resolves the session first, then validates input;
- refuses a records-only session (checklist 61);
- checks org, unit and role on the full resource path;
- counts as a read under the T2-012 read-rate limits;
- audits each read of ISA hours (FERPA: least access, audited reads).

1. **`overcap.list` / `overcap.get` gain display fields.** Add the ISA's display name, the exam title and course, the numbers (`weekStart`, `allocatedMinutes`, `proctoringMinutes`, `limitMinutes`, `maxGradingMinutes`) and `approvable` (false when lowering this unit's grading cannot bring the total within the limit). The shape is `OverCapRow` and `OverCapNumbers2` in T3-003's `types-admin.ts`.
   - Only a `unit_admin` of the request's unit sees these fields.
   - **(L18-1)** `allocatedMinutes` and `proctoringMinutes` are this unit's only. No field carries a cross-unit total or another unit's minutes (R-HRS-044, privacy notice §5). Only `approvable` and `maxGradingMinutes` reflect the other units, as a yes/no and a ceiling.
   - `approvable` is computed on the server with the same function `overcap.decide` uses, so the screen and the decision cannot disagree.
2. **`session.me`.** Returns `AdminSession` (see `types-admin.ts`): `orgId`, `orgKind` (`live`, `demo` or `trial`), `roles`, the `units` the person administers (id and name), `trialEndsOn` for a trial org, and `termEndsOn` for the current term in the org zone.
   - It is derived only from the verified session; nothing comes from the client.
   - For a trial-tenant session it applies T2-017's `withheldRoles`, so host and unit_admin are absent until the phone factor is enrolled.
   - T2-017's `prefs.get` keeps returning `needsSecondFactor`. `session.me` returns the same flag.
3. **`members.list({unitPath, cursor})`.** For a `unit_admin` of that unit: the unit's workers with display name, role, worker access window (start, end, kind, `setBy`), active or records-only, and `futureShifts` (count of assigned shifts after now). No email, no employee ID (CLAUDE.md), no hours. Paged; maximum page size 50.
4. **`events.listUnit({unitPath, from, to, cursor})`.** For a `unit_admin`: the unit's exams in the range with state (draft, locked, frozen, cancelled), times, rooms, required and filled slot counts. No worker names.
5. **`imports.get({jobPath})`.** For a `unit_admin` of the job's unit: the job state, counts, the review rows the Import engine already keeps and the destruction record. Same data the existing `imports.*` callables expose, read-only.
6. **Temporary proctor grading minutes.** `access.addTemporary` accepts `gradingMinutesPerWeek` (whole minutes, 0 to 1200, default 0) and stores it as the membership's `defaultGradingMinutesPerWeek`. T3-003 sends it.

Not in this task: `lateAt` on weekly summary rows (it needs T2-016's lateness, so it goes into the T2-016 follow-up after merge), `walkIns.*` (T2-016), `attention.*` (T2-015), `trialAdmin.*` (T2-017).

## Small behaviours (each gets a tagged test)

- A coordinator of unit A asks for unit B: `NOT_AUTHORIZED`, and the same answer whether B exists or not.
- Another organization's path: `NOT_AUTHORIZED`.
- Records-only session: refused on every callable here.
- Trial session without a phone factor: `session.me` has no host or unit_admin and `needsSecondFactor: true`; `members.list` is refused.
- An over-20 request decided between list and get: `get` shows the decided state, and `approvable` reflects the current numbers.
- `approvable` is false exactly when `overcap.decide` would refuse with the over-limit code. Test both from the same fixtures.
- Empty unit: empty pages, not errors. The cursor ends with `null`.
- Paging past 50: the second page continues with no duplicates, using cursor = ordering value then full path.
- Time zone and DST: `termEndsOn` and `trialEndsOn` are dates in the org zone. Test a term ending the day after DST ends.
- Week and month boundaries: the over-20 numbers use the Mon–Sun week split at month end (P-50).
- Display names: an ISA with no display name shows the fallback "ISA" plus the last 4 characters of an opaque id, never an email.
- Audit: each `overcap.get`, and each `members.list` page, writes one audit read entry naming the unit, never the hours.
- Limits: `events.listUnit` refuses a range over 120 days.

## Done when

- `pnpm check` is green and the Rule Inspector reports 0 errors.
- T3-003's HTTP adapter calls these with no mock fallback for the five reads above.
- A verification record exists in `docs/verification/`, with a Legal build review and no open High.

## Legal required changes (folded)

Accepted in full from `docs/legal/reviews/2026-12-17-T2-018-spec-prereview.md`. Use its exact wording, and test each item.

- **L18-1 (High):** only this unit's minutes. A test checks that the keys of `numbers` are exactly `weekStart, allocatedMinutes, proctoringMinutes, limitMinutes, maxGradingMinutes, approvable`, plus a two-unit fixture test.
- **L18-2 / L18-3:** a full T-22 disclosure record for each `overcap.list` page, each `overcap.get` and each `members.list` page. `subjectIds` are the people returned and `recipient` is the caller. Labels are `school_official` / `legitimate_educational_interest`, or `trial_participant` / `trial_consent` in a trial org. These trial labels are new, so add them to the Audit engine's allowed set. The purpose for `members.list` is `staff_management`. The record carries no minutes and no names. Refusals are audited. This replaces Small behaviour "Audit" above.
- **L18-4:** `futureShifts` is a count of this unit's future shifts only.
- **L18-5:** `imports.get` returns only the review's allowed fields. It never returns staged rows of an `enrollment` job, and never `fileRef`, header text or cell values.
- **L18-6 (trial):** `imports.get` and `access.addTemporary` return `NOT_AUTHORIZED` in a trial org. `overcap.list` returns an empty page and `overcap.get` returns `NOT_AUTHORIZED`.
- **L18-7:** the display-name fallback uses the internal random person ID only. If two rows in one response would show the same value, both show 6 characters. A removed trial tester shows "Removed tester". A test asserts no `@` appears in any `displayName`.
- **L18-8:** `session.me` answers a records-only session with `recordsOnly: true`, `roles: []` and `units: []`. It is the one read here that a records-only session may use.
- **L18-9:** an org_admin without unit_admin, a host and the platform owner get `NOT_AUTHORIZED` from the over-20 reads and from `members.list`. Each refusal is audited.
- **L18-10:** the add-temporary audit entry records `gradingMinutesPerWeek`. Values outside 0 to 1200 return `INVALID_INPUT (invalid-argument)`. Refused in a trial org.
- **L18-11:** `setBy` is a role and a display name, never an email or an ID. `members.list` never includes drops, lateness, check-ins, claim history or busy times.
- **L18-12:** `events.listUnit` pages hold at most 50. `from` after `to`, or a cursor issued for another unit or org, returns `INVALID_INPUT (invalid-argument)`, audited as refused.
- **L18-13:** a coordinator can never decide their own over-20 request. Reading it is logged as a self read.

For the Documentation team: in the privacy notice §5 "Hours ledger" row, add that a coordinator also sees "the grading hours the department would need to lower to". The two lawyer questions in the review go to the CEO's lawyer list.
