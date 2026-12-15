# HANDOFF — read this first

This file lets any person or AI pick up the project with no access to the original chat.
Keep it current: the Documentation team updates it at the end of every work session.

Last updated: 2026-12-15 (America/Los_Angeles)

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
| CEO, product owner | Bhargav Uday Shivbhakta (SDSU MS CS student, CS 160 lecturer) |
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

| Phase | Status |
| --- | --- |
| Phase 1 — Foundations | **In progress** |
| ↳ System design pack | Done, verified in 3 rounds. **Waiting for CEO approval** (the Phase 1 gate) |
| ↳ Threat model | Done (inside the design pack) |
| ↳ Design system | Built (https://claude.ai/artifact/7LxDwTS9ePZia93TjetPKC); verified (2 rounds, approved). **Waiting for CEO approval** — see `docs/design/README.md` |
| ↳ Repo + CI | Repo has full docs; CI not set up yet (starts with Phase 2 scaffold) |
| ↳ First legal review | Not started (needs a human lawyer) |
| Phase 2 — Core engines | Not started. Blocked on Phase 1 gate |
| Phase 3 — Proctoring pack | Not started |
| Phase 4 — SDSU pilot (CS + CY) | Not started |
| Phase 5 — Commercial launch | Not started |
| Phase 6 — Next use-case packs | Not started |

## 5. Open items (owner in brackets)

- [ ] **Legal review 2026-12-15 found 4 High risks** (`docs/legal/reviews/2026-12-15-baseline-review.md`): no real data before a signed agreement; founder conflict of interest and IP (talk to a lawyer before any SDSU contract talks); surveys, score and survey gate likely need union (UAW 4123) bargaining; 20-hour warn-not-block design. CEO decisions needed [CEO]
- [ ] Approve the system design pack [CEO]
- [ ] Approve the design system [CEO]
- [ ] Decide whether to force-push to erase one real faculty ID from the first commit's history (removed in commit a5f1dcb; still in history) [CEO]
- [ ] Create two Firebase projects (staging, production) on the Blaze plan with a monthly
      budget alert [CEO]
- [ ] Confirm decision: web app (installable PWA) instead of native apps for release 1 [CEO]
- [ ] Ask Dr. Roger Whitney (SDSU CS) for the raw data file behind
      https://eli.sdsu.edu/schedule/spring/ [CEO]
- [ ] Ask whoever produces the enrollment export to add Class Nbr and Section columns [CEO]
- [ ] Find out if SDSU approved the 80% exam weighting and the 10 + 10 hour split [CEO]
- [ ] Find out who the department admin is for the pilot, and whether SDSU IT will approve SSO [CEO]
- [ ] Check with HR / labour relations about ISA duty changes, surveys and the Proctor Score [CEO]
- [ ] Choose Apple-ecosystem extras: Apple Wallet pass per claimed slot (needs Apple Developer Program) and/or a later native iOS app (see `docs/legal/third-party-ip.md`) [CEO]
- [ ] Survey questions for professors and ISAs — deliberately deferred [CEO + CTO]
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
