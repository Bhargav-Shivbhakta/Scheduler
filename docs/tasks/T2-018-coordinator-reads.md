# T2-018 — Server reads the coordinator and admin screens need

- **Owner:** CTO. **Build:** Sonnet. **Verify:** Opus (FERPA reads, role checks).
- **Status:** specified 2026-12-17 (decision T-88). Legal pre-review pending.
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
   - The numbers cover this unit and the cross-unit total only. Never send another unit's split (P-43).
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
