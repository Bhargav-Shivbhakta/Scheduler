# Verification — T2-017 SDSU email-link sign-in and the trial org

- **Spec:** `docs/tasks/T2-017-real-signin-demo-org.md` (Legal pre-review folded, T-71); copy in `docs/tasks/T2-017-trial-copy.md`
- **Decisions:** T-74 (as built), T-75 (round 2), T-78 (round 3), T-83 (round 4), T-86 (rounds 5 and 6)
- **Branch / PR:** `phase2/t2-017-signin-trial`, PR #17
- **Verifiers:** Opus, fresh sessions that did not write the code (security-critical: sign-in, tenant isolation, role grants, secrets, purge). Rounds 1–6 by one verifier; the close-out of 98ec890 by a second, separate session.
- **Legal build review:** `docs/legal/reviews/2026-12-17-T2-017-server.md`. No open High.

## Verdict

**APPROVE at `98ec890`.** CI is green on that commit (10 of 10 check runs passed).
**Merge is blocked:** PR #17 is `dirty` against main (see "Open at close-out").

## Rounds

| Round | HEAD checked | Result | Main findings | Fixed in |
| --- | --- | --- | --- | --- |
| 1 | ebe1094 (as built, T-74) | CHANGES REQUIRED | Trial `unit_admin` had no path to a second factor (R-SEC-006). Purge adapter, tester admin and executor were not built. Flaky a11y test from the real clock. | T-75, 79e2a91 |
| 2 | 79e2a91 | CHANGES REQUIRED | Sign-in method read from `credential`, which is null for an email link. MFA path could never be true. Owner list never provisioned (Legal L17-1, High). Purge reached beyond the org. Trial-off refusals not wired. Early-leaver erase kept the Auth user. Tester emails used as document IDs. | T-78, 0373a88 |
| 3 | 0373a88 → db22a4d | CHANGES REQUIRED | **High:** owner sign-in. A project-level email link worked for any address. Fix: only the owner HMAC, a 60-minute link, staging only, audited; `trialAdmin.*` needs a phone factor under 1 hour old. Pepper missing from some identity wiring. Purge missed export files. Silent fallback to a rehearsal tenant. Merged-in T2-014 workers had no access window. | T-83, c51a50c … b5182de |
| 4 | 59cb934 | CHANGES REQUIRED | **High:** phone setup unreachable, because the gate routed on `MFA_REQUIRED` and the server never returned it there. Fix: `prefs.get` returns `needsSecondFactor`, with one contract table shared by mock and server. Pepper binding was kept by hand. `access_ended` was still sent to trial testers. `/api` rewrites missing on the trial channel. Release gate used a typed date instead of proof. | T-86 (1)–(7), 53ee9f8, 20f7960, b7d2e81 |
| 5 | b7d2e81 | CHANGES REQUIRED | Pepper binding could still be forgotten: the graph test was string-based. The production `deploy` job could not pass its own release gate (missing proof and build variables, still used `FIREBASE_TOKEN`). The trial `/api` had no `no-store` or `Date` header. The scrub test used hand-built paths. The T3-003 verifier found that trial refusals of `imports.*`, over-20 and CSV were listed by hand. | T-86 (8)–(13), 64dcea0, d979de4 |
| 6 | d979de4 | CHANGES REQUIRED (one Medium) | Every round-5 fix confirmed. **Medium:** `deploy-web.yml` gave no `id-token: write` to `owner-list-verify` or `deploy`, so Workload Identity sign-in would fail on every release. | 98ec890 |
| Close-out | 98ec890 | **APPROVE** | See below. | — |

## Close-out checks on 98ec890

1. **Permission scope.** `owner-list-verify` and `deploy` each declare `permissions: contents: read, id-token: write` at job level. The workflow's top-level `permissions` is still only `contents: read`. The commit changes only `deploy-web.yml` and the lint test.
2. **The lint test parses jobs.** `[R-SEC-060]` in `tools/lint-rules/trial-admin-workflow.integration.test.ts` splits each workflow into jobs. It requires `permissions: … id-token: write` inside every job that uses `google-github-actions/auth`. Mutation runs, each reverted afterwards:
   - `id-token: write` removed from `deploy`: fails with `deploy-web.yml: deploy:`.
   - Removed from `owner-list-verify`: fails with `deploy-web.yml: owner-list-verify:`.
   - Removed from `deploy` and added to the top-level block instead: fails. The test requires the permission per job.

   All 8 tests in the file pass at HEAD.
3. **CI.** All 10 check runs on 98ec890 passed: check, rules-tests, load-race, audit, audit-dev, gitleaks, rule-inspector, a11y, web-production, legal-review-link.
4. **Round-6 items have not regressed.** 7 targeted test files, 31 tests, all pass:
   - **Branded `Binding` / `withOwnerPepper`:** `apps/functions/src/pepper-bound.ts`. Only `withOwnerPepper` makes a `PepperBound`, and it adds `TRIAL_LINK_PEPPER` to the secrets in the same step. `pepper-binding.test.ts` checks that there is no global binding, that a call-graph search finds no unbound path, and that the checker fails on a fixture with the binding removed. Also passing: `identity-deps.test.ts`, `trial-erase-port.integration.test.ts`.
   - **Deploy job variables and proof:** `[R-ACC-027]`. The `deploy` job needs `[owner-list-verify, web-production]`. It gets `OWNER_LIST_PROOF` from the `owner-list-verify` output and every variable the build job gets. It has no `FIREBASE_TOKEN` or `--token`, and it signs in with a SHA-pinned auth action.
   - **Trial `/api` headers:** `deploy/trial/firebase.json` sends `Cache-Control: no-store` and `Access-Control-Expose-Headers: Date` on `/api/**`. It has no `/api/imports-*` rewrite. Tested by `api-hosting.test.ts` and `staging-gate.test.ts`.
   - **Server refusals in a trial org:** `trial-features.integration.test.ts`, 7 tests. It builds its lists of `imports.*`, over-20 and `*Csv` / file-returning `reports.*` callables from each handler module's exports, and expects every one refused before any read (R-IMP-030, R-PRV-032).

## Legal status

- **No open High.** L17-1 (owner worker-only, High) was fixed in round 3 (T-78 (3)) and confirmed by the verifier. Legal's round-4 re-check (§10) records "no open High".
- **L17-1..8** were fixed in round 3 (T-78) and checked by the verifier in round 3. L17-8, a Low push-body footer, was accepted by Legal for the trial.
- **L17-9..14** are marked Done by Legal in §10.1.
- **L17-15..18** were folded word for word in round 5 (T-86 (6)). At close-out I confirmed them in code:
  - `trial.owner.add` reads "Add tester", and `trial.owner.added` reads "Tester added. The app does not send invites yet: email them the invite text yourself."
  - `/ferpa` shows the trial text in a trial.
  - `signin.trialIntro`, `trialNOT_ON_ROSTER` and `trialORG_INACTIVE` exist.
  - `TRIAL_NOTICE_VERSION = 'trial-v2'` in `engines/identity/trial-notice.ts`. The server refuses until `trial-v2` is recorded.
- Legal has not yet added a re-check entry to its review file that marks L17-15..18 closed. That re-check is the Legal team's to record. It is not a code finding.

## Carried items (not blockers for merge; tracked in HANDOFF)

1. **`imports.get`:** when T3-003 or T2-018 adds it, it must sit behind the same trial `session()` that refuses in a trial org (`refuseInTrial`). It must be exported from the imports handler module so that the export-driven test in `trial-features.integration.test.ts` covers it. A handler added outside these modules must call `refuseInTrial` itself (T-86 (13)).
2. **CEO setup values** (`docs/runbooks/staging-trial-setup.md`, sections A–E and H2), before the first staging deploy and the first release:
   - `WIF_*` (Workload Identity provider and service account; the condition repository is `Bhargav-Shivbhakta/Scheduler`).
   - `TRIAL_*` (`TRIAL_ORG_ID`, `TRIAL_TENANT_ID`, `TRIAL_REHEARSAL_TENANT_ID`).
   - `PLATFORM_OWNER_SDSU_EMAIL`.
   - `TRIAL_LINK_PEPPER`, identical in Secret Manager and GitHub (`staging-admin`, and the production pepper in `production`) and nowhere else.
   - The buckets: `REPORTS_BUCKET`, `IMPORT_BUCKET`.
   - `FIREBASE_*` and `VITE_FIREBASE_*`, `APPCHECK_SITE_KEY`, `PRIVACY_CONTACT` (one value for functions, the web build and the legal file), `OPERATOR_NAME`, `TRIAL_ENDS`.
   - The protected `production` GitHub environment with required reviewers.
3. **Emails sent by hand.** No mail provider is live. The CEO sends the tester invite (runbook H, step 5) and Legal's end-of-trial email (runbook "End-of-trial email", §10.4). Both go from the `PRIVACY_CONTACT` address, never an SDSU account, one per tester or by BCC, with the send date noted in the private ops log. The end-of-trial email goes on the day the in-app banner starts, 14 days before `trialEndsAt`.

## Open at close-out

- **PR #17 is `dirty` (mergeable: false).** Main has moved on (T2-016, PR #20). A trial merge shows content conflicts in 12 files: `HANDOFF.md`, `apps/functions/src/api-hosting.test.ts`, `apps/functions/src/index.ts`, `apps/web/src/api/client.ts`, `apps/web/src/api/http/function-ids.ts`, `apps/web/src/api/types.ts`, `docs/decisions/README.md`, `docs/process/build-checklist.md`, `docs/rules/rules.yaml`, `engines/booking/index.ts`, `engines/notifications/render.ts`, `firebase.json`. Not fixed here. After the CTO merges main:
  - Run a focused re-verify of the security-relevant files: `apps/functions/src/index.ts` (pepper binding of every function), `firebase.json` and `api-hosting.test.ts` (rewrites and headers), and `engines/notifications/render.ts` (the `[Trial]` footer).
  - Check that any new T2-016 callable that writes in an org calls `refuseInTrial` if it is an over-20, import or CSV path. Also check that it binds the pepper if it can grant a role.
