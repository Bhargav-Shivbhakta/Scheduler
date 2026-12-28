# Rules for AI agents working in this repository

Read `HANDOFF.md` first. It says what the project is, where it stands and what is blocked.

## Sources of truth

1. `docs/product/plan-and-spec.md` — what the product must do. Product rules live here only.
2. `docs/architecture/system-design-pack.md` — how it is built: data model, engine
   interfaces, flows, API contracts, security rules, threat model.
3. `docs/decisions/README.md` — every decision, with date and who decided.

If code and these documents disagree, stop and raise it. Do not silently "fix" either side.

## How work moves

Every task follows: **spec → build → verify → CEO review**.

- The CTO (Opus) writes a short task spec naming the rules it must follow and how it is tested.
- A build agent (Sonnet; Haiku for small tasks) writes the code and tests on its own branch.
- A verifier in a **fresh session** that did not write the code reviews it against the spec
  (Opus for security-critical code: sign-in, tenant isolation, security rules, claim
  transactions, check-in codes, billing; Sonnet for routine code).
- Every new or changed feature gets a Legal team review (Opus, fresh session) recorded in
  `docs/legal/reviews/`; an open High legal risk blocks it.
- Nothing reaches the CEO unverified. Verification results go in `docs/verification/`.
- Escalate a task to Opus only when a Sonnet agent fails it twice.
- Give each agent only its task spec and the files it touches.
- Builders self-check against `docs/process/build-checklist.md` before asking for verification; verifiers start from it. Add every new kind of finding to it.
- Legal pre-reviews each task spec before the build starts, and the CTO folds the required changes into the spec.
- Every task spec has a "Small behaviours" section taken from `docs/product/feature-details.md`: expiry and timeouts, empty, loading, offline and error states, double taps and retries, two devices, time-zone and week or month boundaries, races with other users, what each role sees, what is audited, and limits. Each behaviour gets a test, and the verifier checks every one (CEO direction, 2026-12-16).

Full team list and model assignments: `docs/process/teams-and-workflow.md`. Delivery rules (contracts first, per-task notes in `docs/changes/`, direct reviewer-to-builder fixes): `docs/process/faster-delivery.md` (P-69).

## Code rules (enforced in CI once it exists)

- TypeScript, strict mode, everywhere.
- Files ≤ 200 lines. Functions ≤ 40 lines. Split anything that grows past that.
- One feature per folder, tests next to the code.
- Layout: `apps/web/` (app shell, screens) · `packs/<usecase>/` · `engines/<name>/` (only
  `index.ts` is public) · `platform/firebase/` · `tools/` · `docs/`.
- Dependency direction is one way: apps → packs → engines → platform (apps may also import engines and platform directly). Cloud Functions entry points live in `apps/functions` (decision T-15). An engine never imports a pack; platform imports nothing of ours.
- Engines use general words (organization, unit, event, slot, worker, host). Proctoring words
  (ISA, exam, professor) appear only in `packs/proctoring/`.
- The browser never writes to Firestore. Every state change is a Cloud Function that takes
  full resource paths, checks org, unit, role and ownership, validates input, and writes its
  audit entry, domain events and outbox messages in the same transaction.
- Durations in whole minutes; times in UTC; display in the organization's time zone.
- Engines need ≥ 90% test coverage; every rule in the Rules engine is tested.
- Accessibility: WCAG 2.1 AA on every screen.

## Rule traceability

- Every product, design and code rule has a stable ID in `docs/rules/rules.yaml`.
- Tag each test that proves a rule with its ID in the test name, e.g. `it('[R-CLM-001] rejects a 4th claim in one week', …)`, and mark the implementing function with `// @rule R-CLM-001`.
- The Rule Inspector (CI) fails the build when a rule lacks a proving test. Never delete or reuse an ID; retire it with the superseding decision.

## Privacy rules (non-negotiable)

- Never store student names, IDs or grades. Only head counts.
- ISA hours, ratings and scores are FERPA education records: least access, audited reads.
- Never store visa or immigration status.
- Faculty employee IDs are used only for matching and never displayed or committed.
- Never commit real exports, rosters or spreadsheets. Use generated test data.
- Never commit secrets. Secrets live in the deployment environment / Secret Manager.

## Documentation rules

The Documentation team keeps the repo complete enough that the project survives losing every
chat. See `docs/process/documentation-standards.md`. In short: every decision, design change,
verification round and status change is written down in the repo in the same session it
happens, and `HANDOFF.md` plus `docs/CHANGELOG.md` are updated at the end of every session.
