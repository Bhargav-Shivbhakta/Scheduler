# Changelog

Newest first. One line per change; link the file that holds the detail.

## 2026-12-15

- **T2-004 built (branch `phase2/t2-004-audit`, awaiting fresh-session Opus verification and Legal review):** Audit engine (`engines/audit`: `record`, `emit`, `recordRead`, `withAuditedRead`, `list`, `planPurge`), create-only `FirestoreDocTx.create` with an emulator test, `audit` and `domainEvents` security rules with rules tests (CI-only). R-SEC-031, R-PRV-010, R-PRV-018 moved to `implemented`; the rest stay `designed` (reasons in `engines/audit/README.md`).
- **T2-003 Rules engine merged** (PR #2): pure decisions for staffing tiers, credit minutes, lock time, workweek keys in the org time zone (configurable start day), claim eligibility with buffered conflicts, caps and 20-hour limits with a platform ceiling, drops, holds and the over-20 approval math. Every input is validated and malformed input is refused. 343 tests, 100% coverage, 5 Opus rounds, legal review with no High risk (`docs/verification/2026-12-15-T2-003-rules.md`).
- Decisions T-17 (Rules interface and reason→API code map), T-18 (conflicts include buffers, between assignments too), T-19 (holds need eligibility; hold day key; over-cap expiry), T-20 (hour ceiling, hard ≤ soft, workweekStartDay), P-34 (app icon finalists Keystone and Quarters, both to trademark clearance). Rules R-HRS-037..041 and R-CLM-025..030 added; R-CLM-009 retired.
- T2-004 Audit engine spec written.
- **T2-002 Identity & tenancy engine merged** (PR #1): SSO-only sign-in gated by roster and data agreement, admin MFA per sign-in, session expiry, tenant isolation in functions and rules, audited org-admin and platform-owner controls; 3 Opus security rounds + legal review.
- **T2-002 review fixes (Opus verifier S1-S9, Legal L1-L4):** sign-in only through the org's configured provider and subject attribute with IdP-asserted email and audited binding; fail-closed session (bound user, tenant); MFA for admin roles; 12 h idle / 7 day session limits; agreement date and HECVAT reference required to sign in, `orgs-activate`; platform-owner `orgAdmins-grant` / `orgAdmins-revoke`; email index against duplicate people; token revocation after commit; Timestamps for `tokensValidAfter`; rules: explicit people subcollections, ledgers denied, membership-document fallback; claims drop the map instead of failing.
- **T2-002 built (branch `phase2/t2-002-identity`, awaiting fresh-session Opus verification and Legal review):** Identity and tenancy engine (`engines/identity`: sessions, role and host guards, compact claims, sign-in gate, roster and schedule import, removal, createUnit, appointAdmin), Firestore and Auth adapters in `platform/firebase`, callables `units-create` / `admins-appoint` and the sign-in blocking function in `apps/functions`, identity security rules plus emulator rules tests (CI-only). 18 rules moved to `implemented`. Design notes: `ctx` is the first argument of the roster, schedule and removal functions (design pack invariant: every function checks role); `orgAdmin` and `authUid` fields on the person document; the unit map claim is named `u`.
- **T2-001 merged**: monorepo scaffold, CI (pinned Actions, gitleaks, audits, emulator rules tests, Playwright viewport/axe), custom lint checks, Rule Inspector; verified in 2 Opus rounds + CTO check.
- T2-001 verifier fixes applied (service worker precache, Inspector checks a/d/e and manual evidence, lint-rules hardening, package-name import rules, CI hardening, dependency overrides); `docs/licenses.md` added (axe-core MPL-2.0 recorded as a test-only exception).
- Decisions P-30 (score/surveys/gate off until labor relations clears), P-31 (production Firebase project), P-32 (web app only, installable on iPhone/Android, optional APK wrapper), P-33 (every screen size, no overflow; CI viewport matrix). Legal fixes for the over-20 flow (allocation lowered on approval, coordinator confirmation incl. other jobs, preset reasons).
- **T2-001 built (branch `phase2/t2-001-scaffold`, awaiting fresh-session verification):** pnpm monorepo scaffold, ESLint structure/import rules, custom lint-rules checks, Rule Inspector with `docs/rules/report.md`, Vitest + coverage, Firestore deny-all rules test (CI-only), installable PWA shell with viewport/axe Playwright tests (CI-only), GitHub Actions CI and PR template. Dev-environment notes in `README.md`.
- **CEO approved the design pack and design system (P-27): Phase 1 gate passed, Phase 2 started.** Firebase project `scheduler-9f248` recorded (P-28). CEO view on the 10 + 10 split recorded (P-29).
- Decisions P-25 (over-20 claims need coordinator approval) and P-26 (no incident field in release 1); Plan & Spec and design pack (flow 10, `overcap.decide`, `NEEDS_HOUR_REASON`) updated; founder's job details removed from repo files at the CEO's request.
- Baseline legal review (Legal team, Opus): 41 findings, 4 High, 16 product changes, 19 questions for a lawyer. Not cleared for real data (`docs/legal/reviews/2026-12-15-baseline-review.md`).
- Rules catalog verified in 2 rounds and approved: 367 active rules (181 critical); every critical rule needs automated proof of the right kind (`docs/verification/2026-12-15-rules-catalog.md`).
- Rules catalog: 339 rules with IDs (`docs/rules/rules.yaml`); design pack gained a Privacy and operations controls section covering 15 previously undesigned rules; repo copies of both live docs re-synced.
- Design system round-5 minor fixes applied (glass preview text, README contrast wording, 44 px confirm row).
- Decision T-14: legal review gate for every feature; baseline legal review of everything designed so far started.
- Decision P-24: Apple feel within Apple's licences; `docs/legal/third-party-ip.md` added (SF via system font stack only, no SF Symbols on web, no Apple logos, referential word marks; Wallet pass and native iOS app as options).
- Decision P-23: Apple-style glass finish (Design team implementing). Decision T-13: Rule Inspector and rules catalog; Inspection team added; CLAUDE.md gains rule-traceability rules.
- SDSU themes verified (rounds 3–4) and approved by the verifier; design system waiting for CEO approval.
- Decision P-22: per-university themes, SDSU first; Design team adding `sdsu-light` / `sdsu-dark` themes.
- Design system verified in 2 rounds and approved by the verifier (`docs/verification/2026-12-15-design-system.md`).
- Design system built (Geist, pine accent, warm neutrals, Okabe-Ito status colours, 6 components); verification started (`docs/design/README.md`).
- Documentation team added to the Plan & Spec team table.
- Repo initialised with full documentation: `HANDOFF.md`, `CLAUDE.md`, `docs/` (Documentation team set up, decision T-12).
- Check-in changed to a personal code per ISA, handed out by the professor (P-21); Plan & Spec and design pack updated.
- System design pack verified in 3 rounds; all fixes applied (`docs/verification/2026-12-15-system-design-pack.md`).
- System design pack drafted (`docs/architecture/system-design-pack.md`).
- Plan & Spec renamed to "Scheduling Platform — Plan & Spec"; expanded to multi-university, general scheduling platform, engine architecture, teams with model assignments, engineering practices, laws and compliance (FERPA, ADA Title II / WCAG 2.1 AA, HECVAT).
- Spring 2027 CS + CY enrollment analysed (`docs/data/spring-2027-enrollment-analysis.md`).
- Product rules agreed in discussion (staffing tiers, 7-day lock, alerts, hours warning, surveys, Proctor Score) — see `docs/decisions/README.md`.
- Design system started (Design team).
