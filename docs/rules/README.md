# Rules catalog and Rule Inspector

`rules.yaml` is the catalog of every testable rule in the product and its design: one entry per checkable fact, each traced to the spec, the design pack and the tests that prove it. The Rule Inspector uses it to prove each rule is implemented and tested, instead of trusting that it is.

Sources (in priority order): `docs/product/plan-and-spec.md`, `docs/architecture/system-design-pack.md`, `docs/decisions/README.md` (later rows supersede earlier ones, for example P-21 personal per-ISA check-in code over the shared rotating code, and P-22 per-university themes), and `CLAUDE.md`.

## Entry format

```yaml
- id: R-CLM-006
  rule: "An ISA can hold at most 3 claims per week; a 4th claim in the same week is rejected with a weekly-cap reason."
  source: "plan-and-spec.md#claiming-alerts-and-drops"
  decision: P-08
  design: ["Rules.checkEligibility", "policy.weeklyClaimCap"]
  verify_by: [unit, integration]     # unit, integration, e2e, rules-test, load, lint, manual, a11y
  severity: critical                 # critical = security, privacy, money, double-booking, hour limits
  status: designed                   # specified > designed > implemented > tested > verified (or retired)
```

Area codes: ACC access and roles, IMP import, EXM exam posting and lock, STF staffing, CLM claiming and caps, ALR alerts, DRP drops, HRS hours ledger, CHK check-in, SRV surveys and Proctor Score, NOT notifications, SEC security and tenancy, PRV privacy and FERPA, A11Y accessibility, UX design rules, CODE code structure, DOC documentation and process, PERF scale and speed.

Status lifecycle: `specified` (in the spec only), `designed` (the design pack clearly implements it), `implemented` (code exists with a `// @rule` tag), `tested` (a tagged test passes), `verified` (an independent verifier confirmed the test really proves the rule).

## ID rules

- Every rule has a stable ID. IDs never change and are never reused.
- To change what a rule means, retire it and add a new rule with a new ID.
- A removed or superseded rule stays in the file with `status: retired` and a `superseded_by` decision (or rule ID).
- Splitting or merging rules follows the same path: retire the old IDs, add new ones.

## Tagging code and tests

- Every test that proves a rule has the ID in its name, for example `it('[R-CLM-006] rejects a 4th claim in one week', ...)`. A test covering several rules lists each ID in brackets.
- The function that implements the rule has the comment `// @rule R-CLM-006` directly above it.
- Rules checked by lint or CI (CODE area) are tagged in the lint rule's config instead.
- Manual rules (`manual` in `verify_by`) are tagged in the verification file that records the check.

## Rule Inspector

A script in `tools/rule-inspector`, built in Phase 2, run in CI on every pull request. It fails the build if:

1. A rule with status `implemented` or later has no tagged test.
2. A tagged test or `@rule` comment references an unknown or retired ID.
3. Any tagged test fails.
4. A `critical` rule outside the CODE area lacks an integration test or a rules-test (in its `verify_by` set, or tagged in the code). CODE-area critical rules are proved by lint or a unit test instead.
5. A code-structure rule is violated: file length (200 lines), function length (40 lines), import direction (packs to engines to platform only), or proctoring words inside `engines/`.
6. A rule's `verify_by` kind has no matching tagged test (for example `load` listed but no load test tagged).

It also produces a traceability report (rule, design, code, tests, last result), committed to `docs/rules/report.md` on every release.

## Independent inspection

Before each phase gate, a fresh-session Inspector agent (Opus for critical rules, Sonnet for the rest) reads `rules.yaml` and the code, and spot-checks that the tagged tests really prove the rule and do not merely mention the ID: the assertion must fail if the rule is broken. Findings go in `docs/verification/` as a dated file, and rules found not proven drop back one status.

## Maintenance

- A product rule change updates `plan-and-spec.md`, adds a decisions row, and adds, edits or retires entries here in the same session.
- Statuses are advanced by the Inspector report, never by hand, from `implemented` onward.

## Summary counts

| Area | Rules | Critical | Major | Minor |
| --- | --- | --- | --- | --- |
| ACC | 15 | 12 | 3 | 0 |
| IMP | 19 | 6 | 11 | 2 |
| EXM | 24 | 13 | 9 | 2 |
| STF | 14 | 11 | 2 | 1 |
| CLM | 24 | 15 | 9 | 0 |
| ALR | 10 | 5 | 3 | 2 |
| DRP | 12 | 4 | 8 | 0 |
| HRS | 18 | 9 | 9 | 0 |
| CHK | 18 | 14 | 3 | 1 |
| SRV | 34 | 17 | 13 | 4 |
| NOT | 19 | 5 | 12 | 2 |
| SEC | 43 | 33 | 10 | 0 |
| PRV | 17 | 13 | 3 | 1 |
| A11Y | 8 | 1 | 5 | 2 |
| UX | 16 | 0 | 11 | 5 |
| CODE | 23 | 5 | 11 | 7 |
| DOC | 12 | 0 | 9 | 3 |
| PERF | 13 | 2 | 9 | 2 |
| **Total** | **339** | **165** | **140** | **34** |

## Rules not yet covered by the design pack

These are `status: specified`: the product spec requires them, but the design pack has no mechanism for them yet. Each needs a design addition (or a design-system or ops document) before it can be implemented.

- R-IMP-018: Importing is idempotent: re-importing the same semester updates records and does not duplicate offerings, people or busy blocks.
- R-EXM-006: There is no pre-semester posting deadline for exams.
- R-CLM-024: Claim is available one tap from the notification link and requires no typed input from the ISA.
- R-ALR-010: Every alert links directly to the one claim action.
- R-DRP-012: A drop asks for confirmation once, states what will happen, and can be undone for 10 seconds where possible.
- R-HRS-018: Visa or immigration status is never asked for or stored; one hours rule applies to everyone.
- R-CHK-016: An ISA can complete check-in in under 10 seconds (effort budget).
- R-SRV-004: Professors are never blocked for not completing the survey.
- R-SRV-019: The ISA survey takes about 30 seconds and the professor survey about 60 seconds to complete.
- R-SRV-020: Survey questions are configurable and are not hard-coded outside the proctoring pack (questions to be decided later).
- R-SRV-031: A low score never triggers an automatic penalty; it flags coaching or training only.
- R-SRV-032: Incident reports use seat numbers and never student names.
- R-SRV-033: The Proctor Score does not affect claim priority or eligibility in release 1 (open question).
- R-NOT-002: Every notification links directly to the single action it asks for.
- R-NOT-011: Web push on iPhone requires the app added to the home screen, so email is always sent too.
- R-NOT-014: There is no in-app inbox or chat in release 1.
- R-SEC-038: New features are switched on per university with feature flags.
- R-SEC-042: Platform monitoring tracks errors, slow requests, failed notifications and cost per university, and alerts when any passes its limit.
- R-SEC-043: Data and hosting cache are in a US region.
- R-PRV-004: Visa or immigration status is never collected, stored or requested by any field, form or import column.
- R-PRV-011: Data is used only to run the service and never sold or used for ads or AI training.
- R-PRV-014: Check-in codes, tokens and secrets never appear in logs or error messages.
- R-PRV-015: Outside the US (e.g. GDPR) is not offered; data stays in a US region.
- R-PRV-016: An incident plan exists that meets the strictest breach-notification deadline of any state served.
- R-PRV-017: A data agreement making the platform a school official is signed with each university before production use; HECVAT is completed before selling.
- R-A11Y-002: Every action is usable by keyboard alone with a visible focus indicator.
- R-A11Y-003: Every screen works with a screen reader (landmarks, labels, announcements for async results such as claim success or failure).
- R-A11Y-004: Text and UI contrast meets WCAG 2.1 AA ratios (4.5:1 body, 3:1 large text and controls), including in every university theme.
- R-A11Y-005: No meaning is conveyed by colour alone (status always has text or an icon plus label).
- R-A11Y-007: A VPAT / accessibility conformance report exists for buyers before commercial launch.
- R-A11Y-008: Touch targets are large enough for mobile use and pages reflow without horizontal scroll at 320 px width.
- R-UX-001: Posting an exam takes a professor under 2 minutes and requires changing at most 3 fields.
- R-UX-002: Claiming a slot takes an ISA 1 tap from the notification.
- R-UX-003: Semester setup for an admin is 3 uploads plus one review screen.
- R-UX-004: The home screen shows only what needs action now: open slots, a due survey, an exam today.
- R-UX-005: Everything known (course, room, time, check-in times) is pre-filled; users only confirm or change.
- R-UX-006: Warnings are plain sentences with the numbers in them, never only a colour or icon.
- R-UX-007: ISA screens are mobile first; professor and admin screens use the same layouts, wider.
- R-UX-008: Visual style is calm: one type family, generous spacing, accent colours used as accents only.
- R-UX-009: Every destructive action (drop, cancel, override) asks once and states what will happen.
- R-UX-010: Destructive actions can be undone for 10 seconds where possible.
- R-UX-012: The product has its own neutral brand (pine accent, warm neutrals) by default and supports one theme per university.
- R-UX-013: A university theme changes only brand-carrying tokens; status colours, type, spacing and radii never change.
- R-UX-014: The SDSU theme uses the official palette (Bright Red #D41736, Dark Red #A6192E, Charcoal #2D2828, Black #000000; teal #00A39D / #008080 secondary).
- R-UX-015: No university logo is shown until that university approves its use.
- R-UX-016: Nobody types data the platform already knows, and no free-text entry is required for a claim, drop or check-in.
- R-CODE-015: Code is auto-formatted, has no unused code, and uses consistent names (lint check).
- R-CODE-016: Shared types are defined once per engine.
- R-CODE-018: Engines are built in dependency order and none starts until its dependencies pass verification.
- R-CODE-019: No feature goes live without automated tests for its rules, including the edge cases in the spec.
- R-DOC-002: Verification is by an agent in a fresh session that did not write the code; Opus verifies security-critical code and Sonnet routine code.
- R-DOC-003: Verification results are written to docs/verification/.
- R-DOC-004: A task is escalated to Opus only when a Sonnet agent fails it twice.
- R-DOC-005: If code and the source-of-truth documents disagree, work stops and the disagreement is raised, not silently fixed.
- R-DOC-006: Product rule changes are written to plan-and-spec.md plus a decisions row in the same session.
- R-DOC-007: Technical decisions are recorded as a decisions row; history is never edited, only superseded by a new row.
- R-DOC-008: HANDOFF.md and docs/CHANGELOG.md are updated at the end of every session.
- R-DOC-009: Each engine has a README.md next to index.ts describing purpose, public interface, events and invariants.
- R-DOC-010: Every verification round is written as a new file in docs/verification/ with date, subject, verifier, model, findings, fixes and verdict.
- R-DOC-011: Live docs and repo copies are kept in step, and the CHANGELOG notes each sync.
- R-DOC-012: Every rule ID in docs/rules/rules.yaml is stable, never reused, and retired rules keep status retired with the superseding decision.
- R-PERF-005: The first screen loads in under 2 seconds on campus Wi-Fi.
- R-PERF-006: Every user action confirms within 1 second.
- R-PERF-007: Uptime during the semester is 99.9%.
