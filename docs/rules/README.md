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

Area codes: ACC access and roles, IMP import, EXM exam posting and lock, STF staffing, CLM claiming and caps, ALR alerts, DRP drops, HRS hours ledger, CHK check-in, SRV surveys and Proctor Score, NOT notifications, SEC security and tenancy, PRV privacy and FERPA, A11Y accessibility, UX design rules, CODE code structure, DOC documentation and process, PERF scale and speed, HLT health check (R-HLT-001 to R-HLT-013, T2-015).

Status lifecycle: `specified` (in the spec only), `designed` (the design pack clearly implements it), `implemented` (code exists with a `// @rule` tag), `tested` (a tagged test passes), `verified` (an independent verifier confirmed the test really proves the rule).

## ID rules

- Every rule has a stable ID. IDs never change and are never reused.
- To change what a rule means, retire it and add a new rule with a new ID.
- A removed or superseded rule stays in the file with `status: retired` and a `superseded_by` rule ID or decision (for example R-HRS-018 is retired, superseded by R-PRV-004).
- Splitting or merging rules follows the same path: retire the old IDs, add new ones.

## Tagging code and tests

- Every test that proves a rule has the ID in its name, for example `it('[R-CLM-006] rejects a 4th claim in one week', ...)`. A test covering several rules lists each ID in brackets.
- The function that implements the rule has the comment `// @rule R-CLM-006` directly above it.
- Rules checked by lint or CI (CODE area) are tagged in the lint rule's config instead.
- Manual rules (`manual` in `verify_by`) are tagged in the verification file that records the check.

## Rule Inspector

A script in `tools/rule-inspector` (decision T-13), built in Phase 2, run in CI on every pull request. The Inspector itself is specified by R-CODE-024, R-CODE-025, R-CODE-026, R-CODE-027, R-CODE-028. It fails the build if:

1. A rule with status `implemented` or later has no tagged test.
2. A tagged test or `@rule` comment references an unknown or retired ID.
3. Any tagged test fails.
4. A `critical` rule is not proven by an automated check of the right kind: SEC, PRV, CLM, HRS, CHK, ACC and the other behaviour areas need an integration test or a rules-test; UX and A11Y need an e2e test or an automated accessibility check (for example an axe or contrast script over rendered screens in every theme, or a lint/CI check for forbidden assets such as SF font files); CODE needs a CI lint or check; DOC needs a CI check where possible (for example every merged feature PR links a file in `docs/legal/reviews/`), otherwise a recorded manual verification in `docs/verification/` dated within the current phase.
5. A code-structure rule is violated: file length (200 lines), function length (40 lines), import direction (packs to engines to platform only), or proctoring words inside `engines/`.
6. A rule's `verify_by` kind has no matching tagged test (for example `load` listed but no load test tagged).

It also produces a traceability report (rule, design, code, tests, last result), committed to `docs/rules/report.md` on every release.

## Independent inspection

Before each phase gate, a fresh-session Inspector agent (Opus for critical rules, Sonnet for the rest) reads `rules.yaml` and the code, and spot-checks that the tagged tests really prove the rule and do not merely mention the ID: the assertion must fail if the rule is broken. Findings go in `docs/verification/` as a dated file, and rules found not proven drop back one status.

## Maintenance

- A product rule change updates `plan-and-spec.md`, adds a decisions row, and adds, edits or retires entries here in the same session.
- Statuses are advanced by the Inspector report, never by hand, from `implemented` onward.

## Summary counts

Active rules only (417 in the file, 11 retired).

| Area | Rules | Critical | Major | Minor |
| --- | --- | --- | --- | --- |
| ACC | 15 | 12 | 3 | 0 |
| IMP | 19 | 6 | 11 | 2 |
| EXM | 26 | 15 | 9 | 2 |
| STF | 16 | 13 | 2 | 1 |
| CLM | 24 | 15 | 9 | 0 |
| ALR | 10 | 5 | 3 | 2 |
| DRP | 12 | 4 | 8 | 0 |
| HRS | 27 | 17 | 10 | 0 |
| CHK | 18 | 14 | 3 | 1 |
| SRV | 42 | 22 | 15 | 5 |
| NOT | 19 | 5 | 12 | 2 |
| SEC | 45 | 35 | 10 | 0 |
| PRV | 22 | 18 | 3 | 1 |
| A11Y | 14 | 4 | 8 | 2 |
| UX | 39 | 4 | 29 | 6 |
| CODE | 28 | 8 | 13 | 7 |
| DOC | 16 | 3 | 9 | 4 |
| PERF | 14 | 2 | 10 | 2 |
| **Total active** | **406** | **202** | **167** | **37** |

## Rules not yet covered by the design pack

These are `status: specified`: the spec or a decision requires them, but the design pack has no mechanism for them yet (many belong to the design system, legal or process documents instead). Each needs a design addition before it can be implemented.

- R-EXM-006: There is no pre-semester posting deadline for exams.
- R-CLM-024: Claim is available one tap from the notification link and requires no typed input from the ISA.
- R-ALR-010: Every alert links directly to the one claim action.
- R-DRP-012: A drop asks for confirmation once, states what will happen, and can be undone for 10 seconds where possible.
- R-CHK-016: An ISA can complete check-in in under 10 seconds (effort budget).
- R-SRV-019: Usability check: the median ISA survey completes in 30 seconds or less and the median professor survey in 60 seconds or less.
- R-SRV-020: Survey questions are configuration, not hard-coded logic (questions are to be decided later).
- R-SRV-035: Survey question text lives only in the proctoring pack, never in engines.
- R-SRV-040: The survey flag can be switched on for an organization only after its labor relations confirmation is recorded on the org record with a date and a reference; without both, enabling fails.
- R-SRV-041: With the survey flag off, no survey, survey reminder, score or feedback view is created, shown or sent for that organization.
- R-SRV-042: With the survey flag off, pendingSurveyCount stays zero and no survey ever blocks a claim.
- R-SRV-043: With the survey flag off, claiming, drops, check-in, no-show marking and the hours ledger work in full.
- R-SRV-044: Switching the survey flag on or off is audited, and turning it off clears the survey gate for every ISA of that organization.
- R-NOT-002: Every notification links directly to the single action it asks for.
- R-NOT-011: Web push on iPhone requires the app added to the home screen, so email is always sent too.
- R-NOT-014: There is no in-app inbox or chat in release 1.
- R-A11Y-002: Every action is usable by keyboard alone with a visible focus indicator.
- R-A11Y-003: Every screen works with a screen reader (landmarks, labels, announcements for async results such as claim success or failure).
- R-A11Y-004: Text and UI contrast meets WCAG 2.1 AA ratios (4.5:1 body, 3:1 large text and controls), including in every university theme.
- R-A11Y-005: No meaning is conveyed by colour alone (status always has text or an icon plus label).
- R-A11Y-007: A VPAT / accessibility conformance report exists for buyers before commercial launch.
- R-A11Y-008: Touch targets are large enough for mobile use and pages reflow without horizontal scroll at 320 px width.
- R-A11Y-009: Text on a glass surface meets WCAG 2.1 AA contrast against the worst-case backdrop (lightest and darkest content that can sit behind it).
- R-A11Y-010: Glass surfaces fall back to opaque when prefers-reduced-transparency applies (reduced transparency), with text still meeting WCAG 2.1 AA.
- R-A11Y-011: Glass surfaces fall back to opaque when prefers-contrast: more applies (increased contrast), with text still meeting WCAG 2.1 AA.
- R-A11Y-012: Glass surfaces fall back to opaque when no backdrop-filter support applies (browsers without backdrop-filter), with text still meeting WCAG 2.1 AA.
- R-A11Y-013: Every screen reflows at 320 CSS px width without horizontal scrolling or loss of content (WCAG 1.4.10).
- R-A11Y-014: Every screen works at 200% text zoom without clipped or overlapping content or loss of function (WCAG 1.4.4).
- R-UX-001: Posting an exam takes a professor under 2 minutes and requires changing at most 3 fields.
- R-UX-002: Claiming a slot takes an ISA 1 tap from the notification.
- R-UX-003: Semester setup for an admin is 3 uploads plus one review screen.
- R-UX-004: The home screen contains only action-needed items (open slots, a due survey, an exam today) and no other content blocks.
- R-UX-005: Everything known (course, room, time, check-in times) is pre-filled; users only confirm or change.
- R-UX-006: Warnings are plain sentences with the numbers in them, never only a colour or icon.
- R-UX-007: ISA screens are mobile first; professor and admin screens use the same layouts, wider.
- R-UX-008: Design review checklist passes: one type family, spacing from the token scale only, and accent colour used only on accents (buttons, links, focus).
- R-UX-009: Every destructive action (drop, cancel, override) asks once and states what will happen.
- R-UX-010: Destructive actions can be undone for 10 seconds where possible.
- R-UX-012: The product has its own neutral brand (pine accent, warm neutrals) by default and supports one theme per university.
- R-UX-013: A university theme changes only brand-carrying tokens; status colours, type, spacing and radii never change.
- R-UX-014: The SDSU theme uses the official palette (Bright Red #D41736, Dark Red #A6192E, Charcoal #2D2828, Black #000000; teal #00A39D / #008080 secondary).
- R-UX-015: No university logo is shown until that university approves its use.
- R-UX-016: Nobody types data the platform already knows, and no free-text entry is required for a claim, drop or check-in.
- R-UX-017: Glass (backdrop blur) is never placed behind long text, forms, tables or the check-in code; those surfaces are solid.
- R-UX-023: All interactive targets are at least 44 px by 44 px.
- R-UX-024: Release 1 is a web app only: an installable PWA that works from the iPhone home screen and on Android.
- R-UX-025: An optional Android APK is a Trusted Web Activity wrapper of the same web app, with no separate app code.
- R-UX-026: Release 1 contains no native iOS or Android app code and no Apple Wallet passes.
- R-UX-027: No screen has horizontal scrolling at any supported viewport (240x320, 320-430 wide phones, foldables, tablets, laptops, monitors to 2560+ and 4K, TV).
- R-UX-028: No text is clipped or overflows its container at any supported viewport.
- R-UX-029: The 240x320 flip-phone viewport is supported for every screen.
- R-UX-030: Phone viewports from 320 to 430 CSS px wide are supported for every screen.
- R-UX-031: Foldable devices are supported folded and unfolded.
- R-UX-032: On dual-segment foldables, content never spans the hinge.
- R-UX-033: Tablets are supported in portrait and landscape.
- R-UX-034: Laptops and monitors up to 2560 px wide and 4K are supported, with content kept to a readable width.
- R-UX-035: The TV (10-foot) layout uses type scaled by 1.5, a visible focus indicator and full D-pad navigation.
- R-UX-036: The TV layout keeps a 5% overscan margin on every edge.
- R-UX-037: Safe-area insets (notches, rounded corners, home indicator) are respected on every screen.
- R-UX-038: The check-in code never wraps and fits within a 240 px wide viewport.
- R-UX-039: Text is truncated only when an accessible full name (accessible name or visible tooltip/expansion) is available.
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
- R-DOC-013: Every new or changed feature has a recorded legal review in docs/legal/reviews/ before CEO review.
- R-DOC-014: A feature with an open High legal risk cannot ship.
- R-DOC-015: A human lawyer approves before launch and before each new university contract.
- R-DOC-016: Each agent gets only its task spec and the files it touches.
- R-PERF-005: The first screen loads in under 2 seconds on campus Wi-Fi.
- R-PERF-006: Every user action confirms within 1 second.
- R-PERF-007: Uptime during the semester is 99.9%.
- R-PERF-014: The layout tests above run in CI on a device matrix covering every supported viewport class.
