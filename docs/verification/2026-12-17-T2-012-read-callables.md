# Verification: T2-012 read callables, P-42 server enforcement, web HTTP adapter

- **Task spec:** `docs/tasks/T2-012-read-callables.md`, including its folded Legal section; contract in `docs/tasks/T2-012-read-callables-contract.md`
- **Branch / PR:** `phase2/t2-012-read-callables`, PR #18
- **Builder:** Development team (Claude Sonnet)
- **Verifier:** Claude Opus, in a fresh session that did not write the code. This review is security-critical: tenant isolation, claim transactions and FERPA reads.
- **Legal:**
  - pre-review: `docs/legal/reviews/2026-12-17-T2-012-017-spec-prereview.md`
  - build review: `docs/legal/reviews/2026-12-17-T2-012-read-callables.md` (cleared; LR12-1 to LR12-4 closed; records copy final in b94c568)
- **Decisions:** T-70, T-71, T-73, T-76 (as built), T-80 (round 3)

## Round 1 (c333f8f), builder self-report

Scope was incomplete. Round 2 added:
- R-API-009/010/016/017/019 and R-UX-055 to 058
- the change-notice page
- the records download
- the `releasedByChange` note

## Round 2 (babe8f7): CHANGES REQUIRED

- **H1:** HTTP mode had no real auth and no App Check token.
- **Mediums:**
  - `enrolmentConfirmation` retention missing
  - `myRecords` read only the first page
  - outcome titles showed raw event IDs
- **Lows:** nine.
- **Legal:**
  - `exam_reminder` mapping corrected
  - LR12-2, LR12-3, LR12-4

## Round 3 (907e72a): APPROVE

- **H1:** accepted as a T2-017 gate. There is one auth/App Check seam (`apps/web/src/auth/seam.ts`). The release gate fails any build still using `createUnconfiguredAuth`.
- **Mediums and Lows:** all fixed.
- **Legal items:**
  - "A spot reopens" is host-only.
  - Admin audit lists blank P-42 targets.
  - The trial date uses the org's time zone.
- **New mute kind:** `event_reminder` can be muted; no required notice can be muted.
- **Checks:** `pnpm check` passed, 2720 tests, Rule Inspector 0 errors.

## Carried forward

- **T2-017 round 4:** wire the real Firebase Auth client and App Check into the seam. Nothing goes to testers before this.
- **T2-017 early-leaver scrub:** add the per-person paths for `enrolmentConfirmations`, `exportRate` and `releasedByChange`.
- **Event reminder:** the reminder itself is not sent yet. The switch exists.
