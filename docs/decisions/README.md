# Decision log

Every product and technical decision, newest first within each table. A decision changes only
by adding a new row that supersedes the old one (never edit history; mark the old row
"superseded by #N").

Decided by: **CEO** = Bhargav (product owner) · **CTO** = Claude, Opus (architecture) ·
**Verifier** = an independent review agent's finding, accepted by the CTO.

## Product decisions

| # | Date | Decision | Decided by | Notes |
| --- | --- | --- | --- | --- |
| P-33 | 2026-12-15 | **Every screen supported** with no horizontal scroll, text overflow or clipping: flip phones (from 240 × 320), all phones, foldables (folded/unfolded, dual-segment, never across the hinge), tablets, laptops, large monitors (2560+, 4K) and TVs (10-foot UI, focus, D-pad). Reflow at 320 CSS px and 200% zoom. Enforced by a viewport test matrix in CI. | CEO | Design team updating the design system; T2-001 adds the CI viewport test. |
| P-32 | 2026-12-15 | **Release 1 is a web app only**: installable to the home screen on iPhone and Android, optionally packaged as an Android APK wrapping the same web app (Trusted Web Activity). No native apps, no Apple Wallet passes in release 1. | CEO | Confirms T-08. |
| P-31 | 2026-12-15 | Separate Firebase production project created (ID to be recorded). | CEO | Blaze plan and budget alerts to confirm. |
| P-30 | 2026-12-15 | Proctor Score, both surveys and the survey gate sit behind a per-university feature flag, **off by default**, switched on only after that university's labor relations office confirms in writing (recorded on the org). Claiming, check-in and hours work fully without them. | CEO (after legal review) | Answers legal High risk row 4: the risky features cannot run before bargaining is cleared. |
| P-29 | 2026-12-15 | CEO view on the 10 + 10 split: proctoring is already paid, punchable work under the ISAs' existing contracts, and hours stay allocated by those contracts, so the split is not a new working condition; the product will not be marketed yet. | CEO | The software never sets the split; departments enter allocations. Lawyer to confirm (legal review row 4). |
| P-28 | 2026-12-15 | Firebase project created: `scheduler-9f248`. | CEO | Used as staging for now; a separate production project is still needed before real data. |
| P-27 | 2026-12-15 | **CEO approves the System Design Pack and the Design System. Phase 1 gate passed; Phase 2 (core engines) may start.** | CEO | Real data still blocked until a signed data agreement (legal review High #1). |
| P-26 | 2026-12-15 | **No incident-report field in release 1** (seat numbers with exam, room and date could identify a student). Surveys link to the university's academic integrity process; every free-text field warns against student names, IDs, seat numbers or grades and is checked before saving. | CEO (after legal review) | Supersedes the seat-number incident reports in P-15/P-17 design. |
| P-25 | 2026-12-15 | **Over-20-hour claims need coordinator approval.** A claim that would take allocated grading + proctoring over 20 h/week is held as a request: the ISA gives a reason (e.g. "no grading this week"), the department coordinator checks the ISA's actual timesheet and approves or declines; everything is logged; unanswered requests expire 24 h before the exam. Proctoring alone over 20 h stays a hard block. | CEO (after legal review) | Supersedes the warn-and-confirm part of P-07. Pending Legal re-review. |
| P-24 | 2026-12-15 | **Apple feel, within Apple's licences**: the app should feel like an Apple product and fit the Apple ecosystem. San Francisco is used only through the device's system font stack (never bundled); SF Symbols are not used on the web (Lucide instead); no Apple logos; Apple word marks only referentially. See `docs/legal/third-party-ip.md`. | CEO (goal) + CTO (licence rules) | Ecosystem options (Apple Wallet passes, native iOS app) await CEO choice. |
| P-23 | 2026-12-15 | **Glass finish**: the app should feel phenomenal, with Apple-style translucent glass material (backdrop blur, edge highlight, depth) on bars, sheets and floating surfaces; long text, forms, tables and the check-in code stay solid. Text on glass must still meet WCAG 2.1 AA against the worst-case backdrop, with opaque fallbacks for reduced transparency, increased contrast and browsers without backdrop-filter. | CEO | Design team implementing. |
| P-22 | 2026-12-15 | **Brand colors:** the product keeps its own neutral brand (pine accent, warm neutrals) and supports a **theme per university**; SDSU is the first (official palette from brand.sdsu.edu: Bright Red #D41736, Dark Red #A6192E, Charcoal #2D2828, Black #000000; teal #00A39D / #008080 as secondary). A university theme changes only brand-carrying tokens; status colors, type, spacing and radii never change. No university logo until that university approves its use. | CEO | Chosen from three options: per-university (chosen), SDSU everywhere, own company colors. |
| P-21 | 2026-12-15 | Check-in: each ISA gets a **personal code** from the professor, in person. The professor taps the ISA's name; the screen shows that ISA's 6-digit code (and QR) which rotates every 60 s and works only for that ISA. "Mark present" is the backup if a phone fails. | CEO | Replaces the shared rotating code (an ISA could text a shared code to an absent friend). |
| P-20 | 2026-12-15 | Product is a **general scheduling platform**; proctoring is the first use-case pack. Goal: "the Apple of scheduling". | CEO | Later packs: room booking, office hours, shift scheduling. |
| P-19 | 2026-12-15 | **Multi-university**, sold per department (per semester) or per university (per year); free one-semester pilot. Department heads supply timings, rooms and enrollment counts. | CEO | Pricing set after the pilot. |
| P-18 | 2026-12-15 | Proctoring must be a **module** that can plug into a larger platform later. | CEO | Which platform: open. |
| P-17 | 2026-12-15 | Mandatory **ISA survey** after every exam; until done the ISA cannot claim new slots (slots already held stay). Not applied after the ISA's last exam of the term — only reminders then. | CEO | Survey questions deferred. |
| P-16 | 2026-12-15 | **Professor survey** on each ISA's strictness and behaviour after every exam; reminders only, never blocking. | CEO | Questions deferred. |
| P-15 | 2026-12-15 | **Proctor Score**: 70% professor ratings (recent weighted more) + 30% reliability (on-time check-in, no-shows, late drops). Shown after 3 rated exams. ISAs see their own ratings and can dispute; low score → coaching first; professors don't see each other's ratings. | CEO (approved "perfect") | Whether score affects claim priority: open. |
| P-14 | 2026-12-15 | Exams can be posted **any time**; each exam **locks 7 days before** it and its ISA slots **open at that moment**. Professors can change or cancel until the lock; after it only the department admin can. | CEO | Exams posted < 7 days ahead lock and open immediately ("short notice"). |
| P-13 | 2026-12-15 | Usual pattern per course: 3 midterms + 1 final; any number allowed, including no final. | CEO | |
| P-12 | 2026-12-15 | **Staffing tiers**: 1–30 students → 1 ISA; 31–70 → 2; 71–110 → 3; 111+ → 4. Professor always present, not counted. | CEO | 111 vs 125 for the top tier: open. Tiers are department settings. |
| P-11 | 2026-12-15 | Drop: slot reopens, alert to all eligible ISAs, notice to professor; drops < 24 h before are "late drops". | CEO | |
| P-10 | 2026-12-15 | Unfilled slots: urgent push + email to all eligible ISAs at **72 h**, then 48 h and 24 h (24 h also to professor and admin). Messages come only from the platform. | CEO | |
| P-09 | 2026-12-15 | ISA availability comes from the **classes they take** (admin's roster Excel lists their sections), plus optional self-blocked times. | CEO | |
| P-08 | 2026-12-15 | Claiming is **first come, first served**, with caps: 3 claims per ISA per week, 1 shift per day. | CEO (after discussing a fair-assignment alternative) | |
| P-07 | 2026-12-15 | (Warn-and-confirm part superseded by P-25.) **20-hour rule is a warning, not a block**, because the platform cannot see grading hours actually worked. Bold warning with the numbers + a confirmation checkbox (saved). Hard limit only on proctoring alone. Monday hours email. Admin sees a for-information over-20 list. | CEO | Counted per person across all departments (see T-09). |
| P-06 | 2026-12-15 | Credit per slot = exam length + 15 min before + 15 min after, rounded up to the half hour. | CTO, accepted | |
| P-05 | 2026-12-15 | Department provides each ISA's **allocated grading hours**. | CEO | |
| P-04 | 2026-12-15 | Access: only SDSU (university) accounts; ISAs only if on the department's roster (Excel upload); professors from the schedule's instructor field. | CEO | |
| P-03 | 2026-12-15 | Notifications by **push and email**; personal calendar feed (.ics); **no in-app inbox/chat** in release 1. | CEO + CTO | |
| P-02 | 2026-12-15 | Minimum work for professors, admins and ISAs is a core requirement. | CEO | |
| P-01 | 2026-12-15 | Build a platform where departments, professors and ISAs schedule exam proctoring. | CEO | Origin of the project. |

## Technical decisions

| # | Date | Decision | Alternatives considered | Why |
| --- | --- | --- | --- | --- |
| T-16 | 2026-12-15 | Identity engine contract refinements (from T2-002 build and Opus review): import/removal functions take `ctx` first; person gains `authUid`, `orgAdmin`, `lastActiveAt`; org gains `ssoProviderId`, `ssoSubjectAttribute`, `agreementSignedAt`, `hecvatRef`; unit-role claim key is `u` and is dropped (not an error) above the size limit; removal from any unit revokes refresh tokens after commit; `emailIndex/{emailLower}` prevents duplicate people; sign-in accepts only the org's configured SSO provider; admin roles need MFA; sessions expire after 12 h inactivity / 7 days. | Design pack as first written | Security review found provider-confusion takeover and missing MFA/expiry; legal review required agreement gating. |
| T-15 | 2026-12-15 | **Composition root in `apps/`**: Cloud Functions entry points live in `apps/functions` (like `apps/web`). Apps may import packs, engines and platform; packs import engines; engines import platform only; platform imports nothing of ours. `platform/firebase` holds config, rules, indexes, emulator config and thin adapters. | Entry points inside `platform/firebase/functions` | Keeps R-CODE-006 (one-way dependencies) while letting functions wire engines together. Raised by the T2-001 builder. |
| T-14 | 2026-12-15 | **Legal review gate**: every new feature (and every change to an existing one) is reviewed by the Legal team (Claude Opus, fresh session) before CEO review; the review is recorded in `docs/legal/reviews/`; a feature with an open High legal risk cannot ship; a human lawyer approves before launch and before each new university contract. | Legal review only before launch | CEO requirement: check every new feature for violations. |
| T-13 | 2026-12-15 | **Rule Inspector**: every rule gets a stable ID in `docs/rules/rules.yaml`; tests are tagged with rule IDs; a CI script fails the build when a rule lacks a proving test, a test cites an unknown rule, a critical rule lacks integration/rules tests, or code-structure rules are broken; a traceability report is published each release; a fresh-session Inspector agent spot-checks before every phase gate. | Rely on code review alone | CEO requirement: prove every rule we define is actually implemented. |
| T-12 | 2026-12-15 | Documentation team keeps the repo complete enough to resume with no chat history (`HANDOFF.md`, `CLAUDE.md`, `docs/`). | Chat history only | CEO requirement: survive losing the chat. |
| T-11 | 2026-12-15 | AI teams with model assignments (Opus for architecture, security and critical verification; Sonnet for building and routine verification; Haiku for small tasks). | One model for everything | Spend the strongest model only where mistakes are expensive. |
| T-10 | 2026-12-15 | Split documents by reader (public slot vs private assignment, org vs public profile, responses vs feedback view). | Field-level hiding in rules | Firestore rules allow or deny whole documents only. (Verifier A, round 1) |
| T-09 | 2026-12-15 | One **booking record** and one **weekly ledger per person**, read and written in every claim transaction. | Query the person's slots inside the transaction; per-unit ledgers | Queries in a transaction don't lock future matches; hour limits apply across departments. (Verifier A, round 1) |
| T-08 | 2026-12-15 | React + Vite PWA frontend. | Next.js; native apps | Static hosting, installable for push. **Needs CEO confirmation.** |
| T-07 | 2026-12-15 | TypeScript monorepo. | Separate repos | Shared types, one CI, enforced dependency direction. |
| T-06 | 2026-12-15 | Outbox for notifications (deterministic IDs, leases). | Send inside each function | Retries, batching, no lost or double messages. |
| T-05 | 2026-12-15 | Durations in minutes, times in UTC. | Hours, local times | No rounding or daylight-saving errors. |
| T-04 | 2026-12-15 | One document per slot. | Counter on the event | Claims for different slots never contend. |
| T-03 | 2026-12-15 | Tenant = path prefix + Identity Platform tenant per university. | Shared user pool | Strongest separation, simplest rules. |
| T-02 | 2026-12-15 | All writes through Cloud Functions; browser read-only. | Direct writes guarded by rules | Rules can't check caps, conflicts, hour limits across records. |
| T-01 | 2026-12-15 | Firebase (Firestore, Functions, Hosting, Identity Platform); code on GitHub. | AWS; Supabase | CEO's choice; transactions, SSO tenants, hosting in one place. Note: Firestore is the database, hosting is Firebase Hosting (not GitHub Pages). |

## Engineering rules (decided 2026-12-15, CEO)

Files ≤ 200 lines, functions ≤ 40 lines, one feature per folder, 12 independent engines with
one public `index.ts` each, nothing rushed: build engines in dependency order, each verified
before the next starts.
