# Faster delivery without weaker checks (CEO direction, 2026-12-17, decision P-69)

Every check stays: spec, Legal pre-review, build, independent verifier, Legal build review, green CI, CEO review. These rules cut waiting and rework only.

## 1. Contract first

Before screens or server work start on a feature, the CTO writes `docs/contracts/<feature>.md`. It sets every callable's name, input, answer and error codes. It also has a case table, `docs/contracts/<feature>-cases.json`, with inputs, the caller's role and the expected answer or code.

- The server's tests and the web mock's tests both run the same case table, the way `trial-gate-cases.json` does. When the mock and the server disagree, CI fails.
- A screen builder never invents a callable or an error code. If one is missing, the builder asks the CTO, who adds it to the contract first.

## 2. Per-task notes, merged by the CTO

Builders no longer edit `HANDOFF.md`, `docs/CHANGELOG.md` or `docs/decisions/README.md` on their branches. Edits to those three shared files clash on almost every merge, and a branch with a clash gets no CI run.

- Each task writes `docs/changes/<task-id>.md` with:
  - a `## Changelog` line;
  - `## Decisions`, holding the full decision rows with their pre-assigned numbers;
  - `## Status`, holding the line for HANDOFF.
- When the task merges, the CTO folds that file into the three shared files in one docs commit. The file stays as the record.
- The checklist, `rules.yaml` and code files are edited as before. Rule IDs and decision numbers stay pre-assigned per task (T-73).

## 3. Reviewer to builder directly

A verifier or Legal reviewer sends findings that need no ruling straight to the builder and copies the CTO. Examples: a missing test, a wrong error code, exact copy already given by Legal.

The reviewer sends findings that need a ruling to the CTO only. These include:

- a product choice;
- a privacy or security trade-off;
- anything that changes a rule or a contract;
- anything that disagrees with a spec.

The verifier still checks every fix, and nothing merges without the verifier's APPROVE and Legal's "no open High".

## 4. The right model for each job

| Work | Model |
| --- | --- |
| Security reviews (sign-in, tenant isolation, claims, check-in codes, FERPA reads), Legal | Opus |
| Building features | Sonnet |
| Applying exact copy, docs folds, renames, screenshot runs | Haiku |

This spreads usage and keeps the stronger models free for the work that needs them.

## 5. One question list for the CEO

The CTO sends the CEO one short list of open decisions, each with a recommendation. It goes out at the end of a merge batch, not question by question.

## 6. Mechanics

- Keep a PR mergeable: merge main the moment a PR shows `dirty`.
- Push server work before screen work, so verification can start early.
- Verifiers run only targeted tests; CI is the full run.
- At most one full `pnpm check` runs at a time on the 8 GB machine.
