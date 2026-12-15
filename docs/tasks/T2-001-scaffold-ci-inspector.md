# T2-001 — Monorepo scaffold, CI and Rule Inspector

Owner: CTO (spec) · Builder: Development team (Claude Sonnet) · Verifier: fresh session (Claude Opus — CI is security-relevant) · Status: in progress (2026-12-15)

## Goal

An empty but complete monorepo that enforces every code rule automatically, so all later tasks
are built inside guard rails. No product features in this task.

## Rules it implements (from `docs/rules/rules.yaml`)

All `R-CODE-*` rules (TypeScript strict, ≤ 200 lines per file, ≤ 40 lines per function, one-way
dependency direction packs → engines → platform, only `index.ts` public per engine, no proctoring
words in engines, coverage ≥ 90% on engines, Rule Inspector checks R-CODE-024..028), the privacy
rules that CI can check (no committed spreadsheets/CSV/secrets, no SF font files), and
`R-DOC-013..015` (feature PRs must link a legal review file).

## Deliverables

1. **Workspace:** pnpm workspaces + TypeScript project references. Folders: `apps/web` (Vite + React 18 + TS, PWA-ready, renders a placeholder page), `packs/proctoring`, `engines/{identity,calendar,booking,rules,audit}` (each with `index.ts`, a `README.md` stating purpose/interface/events/invariants from the design pack, and one trivial tested function so CI has something to run), `platform/firebase` (`firebase.json`, `.firebaserc` with alias `staging` → `scheduler-9f248`, `firestore.rules` deny-all, `firestore.indexes.json` with the indexes listed in the design pack, emulator config, `functions/` TS package with an empty callable), `tools/rule-inspector`, `tools/lint-rules`.
2. **Lint and format:** ESLint (typescript-eslint, strict) with `max-lines: 200`, `max-lines-per-function: 40` (skipBlankLines/comments), `import/no-restricted-paths` (or eslint-plugin-boundaries) enforcing packs → engines → platform and "only `engines/<x>/index.ts` may be imported from outside the engine"; Prettier.
3. **Custom checks (`tools/lint-rules`)**, each a small TS script with tests:
   - forbidden words in `engines/**` (ISA, exam, professor, proctor — case-insensitive, word-boundary),
   - forbidden files anywhere: `*.xlsx`, `*.xls`, `*.csv` outside `tools/testdata`, SF font files (`SF-Pro*`, `SFNS*`, `SF-Mono*`, `*.otf/*.ttf/*.woff*` whose name starts with SF), private keys, service-account JSON,
   - faculty-ID-like 9-digit numbers in committed text files (allow-list `123456789`).
4. **Rule Inspector (`tools/rule-inspector`)**: reads `docs/rules/rules.yaml`; scans test files for `[R-XXX-NNN]` tags and source for `// @rule R-XXX-NNN`; reads the test runner's JSON report; fails when (a) a rule with status ≥ implemented has no tagged test, (b) a tag cites an unknown or retired ID, (c) a tagged test failed, (d) a critical rule lacks a test of an accepted kind per README rule 4. Writes `docs/rules/report.md` (rule → design → code refs → tests → last result) when run with `--report`. Its own tests use fixture YAML files.
5. **Tests:** Vitest with coverage (v8); threshold 90% for `engines/**`; firebase rules tests scaffold with `@firebase/rules-unit-testing` running against the emulator (one test proving deny-all).
6. **CI (`.github/workflows/ci.yml`)** on pull requests and pushes to main: install, typecheck, lint, custom checks, unit tests + coverage, emulator rules tests, Rule Inspector, accessibility smoke check of `apps/web` (axe via Playwright on the placeholder page), `npm audit`/`pnpm audit --prod` high+ fails, gitleaks secret scan. A PR template with checkboxes: task spec link, rule IDs, verification record link, **legal review file link** (`docs/legal/reviews/…`); a CI step fails a PR labelled `feature` whose body lacks a `docs/legal/reviews/` link.
7. **Docs:** root `README.md` "Developing" section (install, run emulators, run checks); update `HANDOFF.md` status row "Repo + CI".

## Constraints

- Node 20 LTS, pnpm 9. Pin all dependency versions exactly; prefer versions at least 2 weeks old.
- Every file ≤ 200 lines, every function ≤ 40 lines — including the tools themselves.
- No secrets, no real data, no network calls in tests.
- Work on branch `phase2/t2-001-scaffold`; open no PR (the CTO reviews and merges).

## Definition of done

`pnpm install && pnpm check` (one script running everything CI runs except the emulator and
browser steps) passes locally; emulator rules test and axe check pass where the environment
allows (otherwise documented as CI-only); a fresh-session verifier approves.
