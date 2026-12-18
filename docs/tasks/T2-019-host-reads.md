# T2-019: Server reads for the professor (host) screens, and the host contract

- **Owner:** CTO. **Build:** Sonnet. **Verify:** Opus (check-in, tenant isolation). **Legal:** pre-review of this spec, then a build review.
- **Status:** specified 2026-12-17. CTO rulings are decision T-91.
- **Why:** the T3-002 verifier found that the professor screens (PR #24) depend on four reads that don't exist on main. Several existing host callables also differ in name or shape from what the web expects. Per P-69 §1, this task writes the **host contract** first. The server and the web mock then both run the same case table.
- **Rule IDs:** block R-API-050..069.

## 1. Contract files (written first, then the code)

- `docs/contracts/host.md` lists every callable a professor's screens use, with name, input, answer, error codes and the order of checks.
- `docs/contracts/host-cases.json` holds cases with role, input and expected answer or code.
- The server tests run every case. T3-002's mock tests will run the same file.
- **The server is the source of truth for callables that already exist on main.** Copy their real names, shapes and codes into the contract. Don't change them, except where listed in §3.

Existing host callables on main to document exactly:
- `attendance.code`, `attendance.confirm` (answer: a bare array of `{checkinPath, status, method, at, existing}`), `attendance.unconfirm` (`{checkinPath, undone}`), `attendance.extend`, `attendance.window`
- `attendance.confirmNotRun` (`{eventPath, personIds, outcome: 'present'|'not_here'|'not_present', reasonCode}`, one outcome per call)
- `attendance.walkInCandidates` (a bare array), `attendance.requestSubstitute` (`{substitutionPath}`)
- `events.create`, `events.update`, `events.cancel`, `slots.hostSlots`

## 2. New reads

Rules for every new read:
- Resolve the session first, then validate the input.
- Refuse records-only sessions.
- The caller must be a host of the offering or event, checked on the full path, in the caller's own org.
- Count against the T2-012 read-rate limits.
- In a trial org, work only after the trial notice is acknowledged (T2-017 `sessionWithTrialOff`).

1. **`events.listHosted({from, to, cursor})`** returns the caller's own exams in the range as `HostEvent`. The shape is in T3-002 `apps/web/src/api/types-host.ts`:
   - path, offering, title, course code, kind, start and end, unit, locations, `inPerson`, extra ISAs, state, `canEdit`, version;
   - `checkin` (the window, §3);
   - filled and needed counts.
   - Paging: at most 50 per page, a cursor, and a range of at most 120 days.
   - It carries no ISA names.
2. **`offerings.listHosted()`** returns the caller's offerings (path, course code, title, unit, meeting pattern and room) and their units.
3. **`locations.list({unitPath})`** returns the unit's rooms (id, building, room, map URL). It is open to a host or a `unit_admin` of that unit.
4. **`attendance.hostView({eventPath})`** is for a host of that event only. It returns `{assignees, window, cancelled}`.
   - Each assignee: `personId`, `displayName` (with the T2-018 L18-7 fallback, never an email), status (`assigned`, `checked_in`, `no_check_in`, `not_run`, `substitute_pending`), `at` when they checked in, and `afterStart` (P-66).
   - `checkinPath` and `confirmedAt` appear only on the caller's own Mark present that can still be undone.
   - No email, ID, hours, holds, score, contest details or other exams.
   - Each read writes a disclosure record: `subjectIds` are the assignees and the recipient is the caller. Labels are `school_official`, or `trial_participant` / `trial_consent` in a trial org; add these labels to the Audit engine's allowed set if they are missing (T2-015 ruling 5).
   - Another professor's exam returns `NOT_AUTHORIZED` with the sentence "This exam isn't one of yours."

## 3. Changes to existing answers (CTO rulings)

- **`attendance.window`** also returns:
  - `confirmBy`: the exam end + 24 h, the deadline to confirm or mark.
  - `state: 'scheduled'` before the window opens.
  - `firstCodeShownAt`, only after a code has been shown.
  - After `closesAt`, `state` is `closed` as soon as the window ends, without waiting for the close-out job.
- **Attendance errors** carry the same details the web relies on, where the engine has them: `at` for ALREADY_CHECKED_IN, `retryAfterMs` for RATE_LIMITED. Add contract cases for both.
- Nothing else changes. The web adapts to the real names and shapes, and T3-002 maps them in `http/map.ts`.

## Small behaviours (each gets a tagged test)

- A host of offering A asks for an exam of offering B: `NOT_AUTHORIZED`, with the same answer whether B exists or not.
- Another org's path: `NOT_AUTHORIZED`.
- A records-only session is refused.
- A trial session before the notice: `TRIAL_NOTICE_REQUIRED`.
- `hostView` during the window, after the close, after close-out, after cancel, with a substitute pending, and with two hosts: the second host sees the first host's mark but not its undo fields.
- Window `state` at every boundary: start − 15 min exactly, start + 10 min exactly, extended to the exam end, and a DST day.
- `confirmBy` on a DST day.
- Paging past 50 continues without duplicates. Ranges over 120 days and `from > to` are refused.
- An empty list returns an empty page.
- Display names never contain `@`.
- Every `hostView` read is audited, and each refusal is audited.

## Done when

- The contract files exist, and the server runs every case.
- `pnpm check` is green with 0 Rule Inspector errors.
- The `docs/changes/T2-019.md` notes are written: changelog line, T-91 rows and status.
- There is an Opus verification record and a Legal build review with no open High.
