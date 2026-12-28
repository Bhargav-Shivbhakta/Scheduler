# Scheduler

A general scheduling platform for universities. First use case: **exam proctoring** —
professors post exams, ISAs claim proctoring slots, check in with a personal code, and the
department sees coverage and hours in one place.

**Status:** Phase 2 started. The monorepo scaffold, CI and Rule Inspector (T2-001) are in place;
there are no product features yet.

Start here:

- `HANDOFF.md` — what this is, where it stands, what is blocked, how to resume.
- `CLAUDE.md` — rules for AI agents working in this repo.
- `docs/` — product spec, architecture, decisions, verification, data, process.

| Folder | Holds |
| --- | --- |
| `docs/product/` | Product rules (Plan & Spec) |
| `docs/architecture/` | System design pack, diagrams |
| `docs/decisions/` | Decision log |
| `docs/verification/` | Independent verification reports |
| `docs/data/` | Data analyses (no real personal data) |
| `docs/process/` | Teams, workflow, documentation standards |
| `docs/history/` | Session records |

Planned code layout (Phase 2 onward): `apps/web/`, `packs/<usecase>/`, `engines/<name>/`,
`platform/firebase/`, `tools/`.

## Developing

Requirements: Node 20 LTS (see `.nvmrc`), pnpm 9 (`corepack enable` or `npm i -g pnpm@9`), Java 21
only for the Firestore emulator.

```
pnpm install            # install everything (versions are pinned exactly)
pnpm check              # typecheck, lint, format, custom checks, unit tests + coverage, Rule Inspector
pnpm test:rules         # Firestore rules tests on the emulator (needs Java and a network to fetch the emulator)
pnpm emulators          # start the Firebase emulators with demo project demo-scheduler
pnpm build:web          # build apps/web (PWA)
pnpm test:a11y          # Playwright: axe on the placeholder page at 13 viewports and 200% zoom
                        # (first run: pnpm --filter @scheduler/web exec playwright install chromium)
pnpm rules:report       # regenerate docs/rules/report.md (run after pnpm test)
pnpm format             # apply Prettier
```

`pnpm check` is exactly what CI runs in its `check` job. CI also runs `test:rules`, `test:a11y`,
`pnpm audit --prod --audit-level high`, a gitleaks scan, and a final Rule Inspector run over all
reports with `--require-run` (every tagged test must have run and passed). The emulator and
browser steps are CI-only when the local environment cannot download them.

Layout and rules: `CLAUDE.md`. Tag tests `[R-XXX-NNN]` and implementations `// @rule R-XXX-NNN`.
Fixtures for tool tests live in `tools/*/fixtures` (not scanned by the Inspector). Custom checks:
`tools/lint-rules`; Rule Inspector: `tools/rule-inspector`.

**Branch protection (CEO/CTO to set in GitHub):** the `Legal review link` workflow job
(`legal-review-link`) and every CI job (`check`, `rules-tests`, `a11y`, `audit`, `audit-dev`,
`gitleaks`, `rule-inspector`) must be marked as required status checks on `main`. Without this,
a `feature` pull request can merge with no legal review file.
