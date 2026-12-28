# HANDOFF — read this first

This file lets any person or AI pick up the project with no access to the original chat.
Keep it current: the Documentation team updates it at the end of every work session.

Last updated: 2026-12-17 (America/Los_Angeles)

T2-017 sign-in, trial org and staging deploy: built on `phase2/t2-017-signin-trial` (draft PR #17, decisions T-74, T-75 and T-78; Legal review `docs/legal/reviews/2026-12-17-T2-017-server.md`), awaiting verification (fresh Opus) and Legal build review. **Built:** `beforeEmailSent` and trial `beforeUserSignedIn`, the trial gate and refusals, notice acknowledgement, owner-only `trialAdmin.add/remove/list/setRoles/setGateDate`, `trial.addClass`, the purge runner with its Firestore adapter and the `bootstrap/seed/purge` CLI (`tools/trial-org`), `trial-admin.yml` (`staging-admin` environment), the daily 14-day lapse and 7-day erase executor, `[Trial]` prefix and footer on notices, SMS second factor for trial `host` and `unit_admin` (R-SEC-068), the injected e2e clock that fixed the flaky a11y test (R-SEC-069), `deploy-staging.yml` and `deploy-trial-web.yml` over Workload Identity, `build:staging`/`check:staging`, the runbook. **Round 3 (T-78):** sign-in method from the event type, MFA by `firebase.sign_in_second_factor`, owner list provisioned and fail-closed, scoped purge with its own rehearsal tenant, trial-off refusals wired, complete early-leaver erase, deletion alerts, HMAC document IDs. **B-1:** the CEO's acceptance of the trial's risks covers the P-65 shadow trial only, not production or any other organization. **Owner flow (T-83):** the owner signs in at project level by email link (his SDSU address HMAC only), the server grants the `platformOwner` claim and uid, and `trialAdmin.*` needs a phone factor; one-time setup is the `owner-list` step of `trial-admin.yml`. **Production depends on the owner-list step (T-83 (8)-(11)):** `owner-list` writes the list and the pepper canary, `owner-list-verify` checks it, and the release workflow runs that check against the release project and the gate needs its proof; without it production host and admin grants are refused. `beforeEmailSent` refuses project-level email outside staging and email for non-trial tenants. The end-of-trial notice (L17-14) is an in-app banner only. Legal L17-9..13 are built in round 4 (future gate dates, class-title check, `agreedAt`, R-ACC-026). **Web (round 4):** email-link sign-in, trial notice, phone setup and `#/owner/trial` screens and the Firebase client adapter are built; e2e and a11y coverage of the new screens is still to finish.

T2-016 Attendance changes: built on `phase2/t2-016-attendance-changes` (decisions T-79, T-81 and T-82), draft PR #20; round 3 (merged with T2-012 and T2-014, see T-82): `myRecords` walk-in row, admin-confirm notice fix, records-only contest allowance, `late_rejected` held until `PRIVACY_CONTACT` is set (T2-017 to write one value to the web gate and Functions), Legal's exact copy; round 2 (verifier and Legal findings) is built, see T-81: undone Mark present is not a mark, `readUnitHours` excludes no-shows, send-time check of the Mark present notice, "Walk-in not approved" in the walk-in's summary, `walkIns.amend` (R-CHK-049), late-mark decide-by 7 days and rejection notice, no notice points to Needs attention. Next: fresh-session Opus verification and Legal's as-built review. Designed, not built: the Needs-attention item (R-CHK-042, T2-015), the `#orig` credit after correcting a substituted record.

T2-013 Reporting: built on `phase2/t2-013-reporting` (draft PR #13). Legal build review done, no High (`docs/legal/reviews/T2-013-reporting.md`); round-2 rulings are decision T-60 and are built. Next: fresh-session verification of round 2. Carried: the send-time recipient check (L13-10) belongs to T2-010; paste `docs/legal/labor-relations-t2-013-section.md` into the packet when T2-008 merges.

## 1. What this project is

A general **scheduling platform**, sold to universities (paid per department or per university).
The **first use case is exam proctoring**:

- Professors post their exams (midterms, finals).
- The platform works out how many ISAs (Instructional Student Assistants / TAs) each exam needs.
- ISAs claim proctoring slots first come, first served, with fairness caps and an hours limit.
- ISAs check in at the exam with a personal code the professor hands out in person.
- Both sides fill a short survey after each exam; ISAs build a Proctor Score.

Why: SDSU is proposing that exams carry about 80% of the grade (because AI makes homework
unreliable), and that each ISA's 20-hour appointment splits into about 10 h grading and
10 h strict in-person proctoring. Scheduling that by hand does not scale.

Later use cases (same engines, new "packs"): room booking, office hours, shift scheduling,
and integration into a larger platform.

## 2. People and roles

| Role | Who |
| --- | --- |
| CEO, product owner | Bhargav Uday Shivbhakta |
| CTO / architect | Claude (Opus) |
| Teams | AI agent teams — see `docs/process/teams-and-workflow.md` |

Final authority on legal, security and employment questions: a human lawyer and the
university's own IT and HR. AI teams prepare and flag.

## 3. Where everything is

| What | Repo path | Live doc (claude.ai, owner's account) |
| --- | --- | --- |
| Product rules (source of truth) | `docs/product/plan-and-spec.md` | https://claude.ai/artifact/RcdKJgBBZkvQrBRWTbwHux |
| System design pack (how it is built) | `docs/architecture/system-design-pack.md` | https://claude.ai/artifact/A9xBQu76AqxKZrTQcxrmrn |
| Diagrams (as Mermaid text) | `docs/architecture/diagrams.md` | embedded in the two docs above |
| Decision log | `docs/decisions/README.md` | — |
| Verification reports | `docs/verification/` | — |
| Data analysis (Spring 2027 CS + CY) | `docs/data/spring-2027-enrollment-analysis.md` | — |
| How the teams work | `docs/process/teams-and-workflow.md` | — |
| Documentation rules | `docs/process/documentation-standards.md` | — |
| Rules catalog (339 rules) and Rule Inspector | `docs/rules/` | — |
| Legal reviews | `docs/legal/reviews/` | — |
| Third-party IP (Apple fonts, icons, marks) | `docs/legal/third-party-ip.md` | — |
| Design system | `docs/design/README.md` | https://claude.ai/artifact/7LxDwTS9ePZia93TjetPKC |
| Session records | `docs/history/` | — |
| Change history | `docs/CHANGELOG.md` | — |
| Rules for AI agents in this repo | `CLAUDE.md` | — |

If the repo copy and the live doc disagree, the **newer one wins**; check the date at the top
of each file and record the sync in `docs/CHANGELOG.md`.

## 4. Status

### Where things stand (2026-12-17, 8:55 PM PST): building is on hold, design review in progress (P-80)

**On main:**
- the engines;
- T2-008 over-20 requests, T2-009 imports, T2-010 notifications, T2-011 attendance, T2-012 read callables, T2-013 reporting;
- T2-014 access windows, T2-016 attendance changes, T2-017 SDSU sign-in and trial org;
- T3-001 ISA screens;
- P-69 faster delivery.

**Paused branches.** Each builder pushed its work and stopped; restart only when the CEO says go:

| Task | Branch / PR | State |
| --- | --- | --- |
| T2-018 coordinator reads | PR #25 @ f9b0f36 | Round-1 verifier fixes made; needs CI, re-verify, Legal build review |
| T2-019 host reads and contract | `phase2/t2-019-host-reads` @ d05e811 | Contract and about half the build; Legal pre-review folded as ruling (L19-1..17) |
| T3-002 professor screens | PR #24 @ 067769f | Round 2 about half done; stale mock tests; waits on T2-019 |
| T3-003 coordinator screens | PR #23 @ ebfe1d6 | Round 2 items 1–10 done; `NEEDS_WORKER_RECONFIRM` text and T2-018 row shapes left |
| T2-015 nightly health check | PR #27 @ accfd8d | 4 of 21 checks wired; notices not built; not yet verified |

**Design** (P-77, P-78; see `docs/design/README.md`):
- the mockup canvas: ISA app on 16 devices, plus first sketches;
- the live preview of the built screens;
- the system maps.

Professor, coordinator, org admin and owner screens at every size come next, after CEO feedback.

**New decisions tonight, not built yet:**
- P-72: no reclaim after a drop.
- P-73: a drop under 24 hours needs the coordinator.
- P-74: lock and open N days before, 10 by default, set per department. Code and `docs/rules/rules.yaml` still say 7 days (R-EXM-001, R-CLM-001, R-NOT-003); update both when building.
- P-75: the grading design.
- P-76: who sees a profile.

`docs/product/plan-and-spec.md` already states them. Until those tasks are built, **the code and the plan disagree on these points, on purpose.**

**Waiting on the CEO:**
1. Which time-saving options to take (P-79).
2. Feedback on the ISA mockups.
3. The go to restart.
4. Email provider.
5. Legal name wording and privacy email.
6. The setup clicks in `docs/runbooks/staging-trial-setup.md`.
7. Lawyer items: company formation; the Quarters trademark; the inferred-hours disclosure question; whether future shift counts are FERPA records; whether a declined walk-in must be reported to HR; the minimum count for org totals.

| Phase | Status |
| --- | --- |
| Phase 1 — Foundations | **In progress** |
| ↳ System design pack | Done, verified, **approved by CEO 2026-12-15** (P-27) |
| ↳ Threat model | Done (inside the design pack) |
| ↳ Design system | Built (https://claude.ai/artifact/7LxDwTS9ePZia93TjetPKC); verified, **approved by CEO 2026-12-15** — see `docs/design/README.md` |
| ↳ Repo + CI | **Done 2026-12-15**: monorepo, CI, custom checks, Rule Inspector merged (T2-001) |
| ↳ First legal review | Not started (needs a human lawyer) |
| Phase 2 — Core engines | **Started 2026-12-15** (Phase 1 gate passed). T2-001 scaffold, **T2-002 Identity & tenancy engine** (PR #1) and **T2-003 Rules engine** (PR #2, Opus 5 rounds, legal no High) merged. **T2-004 Audit engine** (PR #3, Opus 4 rounds, legal no High) merged. **T2-005 Calendar engine** (PR #4, Opus 2 rounds, legal no High) merged. **T2-006 Hours ledger engine** (PR #5, Opus 3 rounds, legal no open High) merged. **T2-007 Booking engine** (PR #6, Opus 4 rounds plus addendum, legal no open High) merged 2026-12-16. **T2-011 Attendance engine** (PR #8, Opus 4 rounds, legal no High) merged 2026-12-16. **T2-013 Reporting engine** (PR #13, Opus 3 rounds, legal approved with conditions) and **T2-010 Notifications engine** (PR #9, Opus 5 rounds, legal no open High) merged 2026-12-17. Also merged 2026-12-17: T2-008 over-20 requests (PR #12), T2-009 Import (PR #10), T3-001 worker screens (PR #11), **T2-012 read callables** (PR #18, Opus 3 rounds, Legal no High; `docs/verification/2026-12-17-T2-012-read-callables.md`) and **T2-014 access windows and temporary proctors** (PR #19, Opus 2 rounds, Legal no High; merge fix for R-ACC-038 on `prefs.update` and `calendar.revoke`; `docs/verification/2026-12-17-T2-014-access-windows.md`). Feature detail register: `docs/product/feature-details.md`. **T2-016 attendance changes** merged (PR #20). In flight: **T2-015 health check** (building), **T2-018 coordinator reads** (building), **T2-017 real sign-in and trial org** (PR #17, round 4: owner sign-in flow (T-83), import owner pepper, purge of export files, tenant guards, Legal L17-9..13, then web sign-in screens and real Auth/App Check), **T3-002 professor screens** and **T3-003 coordinator/admin screens** (building against the mock server for unmerged parts; T-84, T-85). Next: T2-015 health check after T2-016 merges. Planned: Feedback, billing, staging. ETA plan (revised for the CEO 2026-12-17): engines done Dec 17 (ahead of plan); ISA screens merge ~Dec 18; read callables plus the P-52..P-59 changes ~Dec 22; professor, coordinator and admin screens, access windows (P-49) and the nightly health check (P-63) ~Dec 29; **CEO test build on staging with generated test data ~Dec 30–Jan 2** (CEO acceptance test of every role before any SDSU access); 300-worker load test and fixes ~Jan 4–8; earliest SDSU access ~Jan 11–12, before classes on Jan 21, 2027, and only once the data agreement is signed and the lawyer items are settled; hiring module and switched-off features after that. Hard go-live gate: 300-worker staging load test (R-PERF-003, R-CLM-016, R-CLM-038). Booking follow-ups: `docs/verification/2026-12-16-T2-007-booking.md`. Follow-ups for Booking are listed in `docs/verification/2026-12-15-T2-005-calendar.md` and `docs/verification/2026-12-15-T2-006-hours.md`. Follow-ups from T2-003 are listed at the end of `docs/verification/2026-12-15-T2-003-rules.md` |
| Phase 3 — Proctoring pack | **Started 2026-12-16** (in parallel with the engines, CEO). **T3-001 app shell and worker screens** built on `phase3/t3-001-worker-screens` (draft PR), round 5 (T-67: clock-skew hardening, .ics duration, punch-note zone) after round 4 (T-65: release gate in the deploy tool; T-66: time zones on every screen, runbook `docs/runbooks/web-release.md`) after round 3 (T-57: Legal re-check, verifier M4..M7, CEO P-41..P-48) applied, awaiting re-verification (`docs/verification/2026-12-16-T3-001-screens.md`); a production build cannot sign anyone in and a release tag is blocked until Legal supplies the operator details (`apps/web/src/legal-config.json`); runs on a mock server until T2-008..T2-011 merge (`apps/web/README.md` lists the API assumptions). T3-002 (professor screens) and T3-003 (coordinator and admin screens) specified 2026-12-17 (`docs/tasks/T3-002-professor-screens.md`, `docs/tasks/T3-003-coordinator-admin-screens.md`); next: Legal pre-review, CTO and CEO choices listed at the end of each spec, then build |
| Phase 4 — SDSU pilot (CS + CY) | Not started |
| Phase 5 — Commercial launch | Not started |
| Phase 6 — Next use-case packs | Not started |

## 5. Open items (owner in brackets)

- [x] **T2-014 worker access windows** merged 2026-12-17 (PR #19). Grace decided at 30 days (P-71). Still open: deployment setting `PRIVACY_CONTACT`. [CEO]

- [ ] **Legal review 2026-12-15 found 4 High risks** (`docs/legal/reviews/2026-12-15-baseline-review.md`): no real data before a signed agreement; founder conflict of interest and IP (talk to a lawyer before any SDSU contract talks); surveys, score and survey gate likely need union (UAW 4123) bargaining; 20-hour warn-not-block design. CEO decisions needed [CEO]
- [ ] Decide whether to force-push to erase one real faculty ID from the first commit's history (removed in commit a5f1dcb; still in history) [CEO]
- [ ] Firebase: staging `scheduler-9f248` and a production project exist; record the production project ID; confirm Blaze plan and a monthly budget alert on both [CEO]
- [ ] Ask Dr. Roger Whitney (SDSU CS) for the raw data file behind
      https://eli.sdsu.edu/schedule/spring/ [CEO]
- [ ] Ask whoever produces the enrollment export to add Class Nbr and Section columns [CEO]
- [ ] Find out if SDSU approved the 80% exam weighting and the 10 + 10 hour split [CEO]
- [ ] Find out who the department admin is for the pilot, and whether SDSU IT will approve SSO [CEO]
- [ ] Talk to a lawyer about the founder conflict of interest and IP before any SDSU contract talks (CEO confirmed he will) [CEO]
- [ ] Check with HR / labour relations about ISA duty changes, surveys and the Proctor Score [CEO]
- [ ] Survey questions for professors and ISAs — deliberately deferred [CEO + CTO]
- [ ] Hiring module (P-38): data-agreement addendum with SDSU before any resume is stored; find SDSU's ISA/TA hiring owner and written procedure; lawyer questions in `docs/legal/reviews/2026-12-16-hiring-module-prereview.md` [CEO]
- [ ] Lawyer: founder's position as an SDSU teaching associate until graduation (P-37): §1090 [CEO]
- [ ] Lawyer (from T2-005 legal review): notice and pay when a shift is cancelled; FERPA status and retention of ISA busy blocks; whether admins should see blocked times at all [CEO]
- [ ] Lawyer (from T2-004 legal review): contract clause for subpoenas or police requests served on the platform; export warning; support access in the university's annual FERPA notice; university confirms the legitimate-interest table [CEO]
- [ ] Before go-live: write-once audit export, IAM delete restriction, Cloud Audit Logs; destruction record per purge run; support-access grants (R-SEC-040) [CTO]
- [ ] Re-sync the live Design Pack doc with the repo copy (rows amended by T-22, T-24, T-25) [CTO]
- [ ] Lawyer: trademark clearance for the product name and icon **Quarters** (P-45, P-62); name fallbacks Rota, Shiftbook, Hourline; icon fallback Keystone [CEO]
- [ ] HR / lawyer (from T2-003 legal review): which day CSU's workweek starts for the 20-hour limit; whether UAW 4123 needs notice of weekly/daily caps and late-drop records; what written instruction is needed to raise the 20-hour ceiling [CEO]
- [ ] HR: confirm the CSU workweek start day (CEO believes Monday; the contract text said Sunday) and the pay-period cut-off (CEO: month end, report by the 1st, P-51) [CEO]
- [ ] Lawyer (from T2-013 pre-review): SDSU's FERPA notice covers coordinators reviewing ISA time; may a department use the platform's scheduled-shift record when approving PeopleSoft time, and must ISAs be told in writing [CEO]
- [ ] Before go-live (from T2-010 reviews): keep the calendar-feed token out of Cloud Run and Hosting request logs; email provider DPA, US processing, sub-processor list, tracking off; feed-link warning in the UI [CTO]
- [ ] Before go-live (from T2-010 round 5, T-62): the failed-message monitoring alert must cover every required notice kind and be live before any organization goes `active` (L10-14); T2-009 passes `termId` on the closed-membership event and switches `identity/close-role.ts` to `membershipChangedEvent`; T2-008 emits `slot.holdEnded {path, state, reason}` when an over-20 hold ends; confirm the `orgs/{org}/legalHolds` storage path with Audit and keep a person's notices under a person hold in any category (Low) [CTO]
- [ ] CEO questions from the feature detail register (`docs/product/feature-details.md`, "Top 25 missing details") [CEO]
- [ ] Before go-live (from T2-010): monitoring alert for required notice kinds (L10-14); feed rate limiter is per instance [CTO]
- [ ] Before any org goes active: R-RPT-020 records-request export and `enrollment` retention schedule; Import class-roster attestation in place (T-61) [CTO]
- [ ] Pricing, product name, company structure, lawyer [CEO]
- [ ] Which larger platform this plugs into, and when [CEO]

## 6. Decided so far (short form — full log in `docs/decisions/README.md`)

- Staffing: 1–30 students → 1 ISA, 31–70 → 2, 71–110 → 3, 111+ → 4; the professor is
  always in the room and is not counted. Split rooms get ≥ 1 ISA each. Professors may ask
  for more, never fewer.
- Professors post exams any time. An exam **locks 7 days before**; at that moment its
  slots open for claiming. After the lock only the department admin can change or cancel it.
- Claiming is first come, first served, with caps (3 claims per week, 1 shift per day).
- Unfilled slots trigger alerts at 72 h, 48 h and 24 h. Drops reopen the slot and alert everyone.
- Hours: a soft warning when allocated grading + proctoring would exceed 20 h/week (ISA
  must tick a confirmation), and a hard limit on proctoring alone. Counted per person across
  all departments.
- Check-in: **each ISA gets a personal code** from the professor, in person (decided
  2026-12-15). Code is per ISA, rotates every 60 s.
- Mandatory ISA survey after every exam blocks new claims until done (not after the
  term's last exam). Professor survey has reminders only.
- Proctor Score = 70% professor ratings + 30% reliability, shown after 3 rated exams; ISAs
  see and can dispute their ratings.
- Tech: Firebase (Firestore, Cloud Functions, Hosting, Identity Platform with each
  university's SSO), TypeScript monorepo, React + Vite PWA, all writes through Cloud
  Functions, 12 reusable engines, files ≤ 200 lines, functions ≤ 40 lines.
- Legal: ISA hours/ratings/scores are FERPA education records; never store student names.

## 7. How to resume work (for an AI agent)

1. Read `CLAUDE.md` (rules), then this file, then `docs/product/plan-and-spec.md`, then
   `docs/architecture/system-design-pack.md`.
2. Check section 4 for the current phase and section 5 for blockers.
3. Do not start Phase 2 code until the CEO has approved the design pack (recorded in
   `docs/decisions/README.md`).
4. Every task: spec → build → independent verification → CEO review (see
   `docs/process/teams-and-workflow.md`).
5. At the end of the session, update this file and `docs/CHANGELOG.md`.
