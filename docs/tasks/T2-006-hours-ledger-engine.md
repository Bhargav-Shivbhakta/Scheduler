# T2-006 — Hours ledger engine

Owner: CTO (spec) · Builder: Development team (Claude Sonnet) · Verifier: fresh session, **Claude Opus**. It is security-critical because it handles FERPA hours records and the 20-hour limit. · Legal: Legal team review · Status: specified (2026-12-15)

## Goal

The weekly hours ledger is one document per person per week, covering all units. Booking (T2-007) changes it inside its claim, drop and change transactions, and admins set grading allocations. The Hours ledger engine is the only code that writes ledgers. Booking calls it in the same transaction through its public `index.ts`. This engine sits before Booking in the dependency order (T2-007 imports it).

## Sources

- **Design pack:** Firestore data model (`ledgers/{weekKey}`, membership `defaultGradingMinutesPerWeek`); Engine interfaces (Hours ledger row); flows 4, 5, 8 and 10 (the ledger parts); Scheduled jobs (Weekly summary); security rules (ledgers are denied to clients); Privacy and operations controls.
- **Decisions:** P-07, P-25, P-30, T-17 (field-name mapping: engines say `workMinutes` / `allocatedMinutes`), T-19, T-20, T-21..T-25 (audit, disclosure records), T-27.
- **Rules:** R-HRS-001, R-HRS-010, R-HRS-011, R-HRS-012, R-HRS-016 (ledger side), R-HRS-031 (audit part for allocations), R-HRS-032 (read part), R-HRS-036, R-HRS-041, R-PRV-006, R-SRV-034 / R-PRV-025 (audited reads), R-SEC-021 (ledger part). Rules that need Booking or Reporting stay `designed`, and the reason goes in the README.

## Build (`engines/hours`, general words only)

1. **Ledger document** `orgs/{o}/people/{p}/ledgers/{weekKey}`, with these fields:
   - `allocatedByUnit {unitId: minutes}`
   - `workMinutes`
   - `entries[]` (slotPath, unitId, minutes)
   - `version`

   The week key comes from Rules `weekKeyFor`, using the org time zone and `workweekStartDay` loaded from the org policy (R-HRS-041). The time zone is never taken from the caller.
2. **`addWork(tx, personPath, slotPath, unitId, startsAt, minutes, deps)` and `removeWork(...)`.**
   - These are idempotent by `slotPath`: adding a slot that is already present changes nothing, and removing a slot that is absent changes nothing.
   - `workMinutes` always equals the sum of `entries` (R-HRS-016). The engine refuses any write that would break this.
   - `moveWork(tx, personPath, slotPath, newStartsAt, newMinutes)` handles admin changes: the entry moves to the right week, and the old and new weeks are written in the same transaction.
3. **`setAllocation(ctx, personPath, unitPath, weekKey, minutes, reason, deps)`.**
   - Only the unit admin of that unit may call it.
   - `minutes` must be a whole number from 0 up to the org's soft limit.
   - `reason` is a fixed code, never free text.
   - The change is audited with before and after values, and it emits `ledger.allocationChanged`.
   - If no allocation is set for a week, `allocationFor` falls back to the membership's `defaultGradingMinutesPerWeek` (R-HRS-011).
   - `lowerAllocationForApproval(tx, ...)` exists for flow 10. It may only lower the allocation, never raise it, and it uses Rules `decideOverCap`.
4. **`ledgerView(tx, personPath, weekKey, policies)`.** This returns the input shape that Rules `checkEligibility` expects (`allocatedMinutes` across all units, plus `workMinutes`). It is a pure mapping with tests. Hour limits apply per person across every unit (R-HRS-010).
5. **Reads.**
   - `readOwnWeek(ctx, weekKey)` lets a worker read their own week.
   - `readUnitHours(ctx, unitPath, weekKey)` lets a unit admin read their own unit's members. It shows only that unit's allocation, plus a total-across-units flag, and it never shows other units' breakdowns.
   - Both reads are audited through Audit `withAuditedRead` / `recordRead`, with a structured disclosure, purpose `review` or `inspection`, and category `hours` (R-PRV-006, R-PRV-025).
6. **Fail closed.**
   - Validate every input: whole minutes, finite instants, valid paths inside `ctx`'s org, and a time zone that is present.
   - Never default a missing ledger field silently. A missing ledger document means an empty week; document this.
   - No rule depends on any personal attribute (R-HRS-036).
7. **Firestore rules.** Ledgers stay deny-all for clients; add a rules test that confirms it. All reads go through functions.

## Constraints

- Follow CLAUDE.md.
- Import identity, rules and audit only through their `index.ts`.
- No proctoring words.
- 100% coverage threshold on `engines/hours`.
- Audit entries carry minutes and the slot path only. They never carry reasons beyond the fixed code.
- Branch `phase2/t2-006-hours`, worktree `/home/claude/wt-t2-006`.

## Definition of done

- `pnpm check` and CI are green.
- Every fully decided rule has a tagged test that proves it, with no borrowed tags.
- The Opus verifier approves.
- A legal review is recorded.
