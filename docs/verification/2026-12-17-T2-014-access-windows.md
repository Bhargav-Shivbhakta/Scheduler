# Verification — T2-014 worker access windows and temporary proctors

- **Spec:** `docs/tasks/T2-014-access-windows.md` (Legal pre-review folded, T-72; P-68 applied)
- **Decision:** T-77 (as built, round 2)
- **Branch / PR:** `phase2/t2-014-access-windows`, PR #19
- **Verifier:** Opus, fresh session that did not write the code (security-critical: access, tenant isolation)
- **Legal build review:** `docs/legal/reviews/2026-12-17-T2-014-access-windows.md` — no open High

## Rounds

| Round | HEAD | Result | Findings |
| --- | --- | --- | --- |
| 1 | 27ee98b | CHANGES REQUIRED | The close job could stall with no cursor; a read crossed into another organization before the org check; credit ceilings anchored to the wrong term. |
| 2 | a65f01a | **APPROVE** | All round-1 findings fixed: close and notice jobs page by cursor; org, unit and role checked before any read; ceilings anchored to the person's own term (regular ISAs: 30 grace days as an org value); enrollment answer for temporary proctors only; records-only sign-in audited and unable to change devices, feed or preferences. |

Legal LB-4 copy (`access.ended`, ended-early none and pending) applied at 3b3e486, CI green.

## Merge of main (T2-012) — CTO, 2026-12-17

Merging main after T2-012 landed (f2ae038 plus this commit) needed two fixes, both checked by the CTO:

1. **Test seed.** T2-012's shared test world (`apps/functions/src/world-seed.fakes.ts`) seeded workers without a `workerAccess` window, which T2-014 makes required. 20 tests failed with `RECORD_INVALID`. The seed now gives every test worker an open window.
2. **Real gap, fixed: R-ACC-038 on T2-012's new callables.** The web `prefs.update` path (`prefsUpdateAny`) and `calendar.revoke` in `apps/functions/src/api-prefs.ts` used a session that did not refuse a records-only account. So in the 30 records-only days a removed ISA could still change notices and the calendar link, against Legal LB-3. Both now refuse with `permission-denied`, tagged `@rule R-ACC-038`, with a test in `api-prefs.integration.test.ts`. The other T2-012 writes (`claimAny`, `drop`, `resolveMove`) are unit-scoped. A records-only session carries no units, so they were already refused. Reads of the person's own hours and records stay open, as designed.

Local `pnpm check` after the merge: 2901 tests passed, Rule Inspector 611 rules and 0 errors.

## Carried

- The trial-org refusal of temporary proctors (`refuseInTrial`) is wired by T2-017, which owns the trial switch.
- The audit of own-record reads is carried to T2-012 (merged) and T3 screens (noted at 3b3e486).
