# T2-017 — Real SDSU sign-in for allow-listed testers, the trial org and the staging deploy

- **Owner:** CTO (spec)
- **Builder:** Development team (Claude Sonnet). The deploy and the click-step runbook go to the Ops team (Sonnet).
- **Verifier:** fresh Opus session. Sign-in, tenant isolation, deploy identity and the production gate are all security-critical.
- **Legal:** pre-review done (`docs/legal/reviews/2026-12-17-T2-012-017-spec-prereview.md`, TR-n; and L3-2, L3-12, L3-13 of the T3 pre-review), folded in by T-71. All trial copy is in `docs/tasks/T2-017-trial-copy.md`, word for word.
- **Status:** specified 2026-12-17 (P-65, P-67; T-70, T-71). Partly built 2026-12-17 (T-74): see HANDOFF for what is not built. Cleared to build. The trial may start only when the trial gate below is met.

## Goal

A trial on the staging project `scheduler-9f248` with real SDSU accounts. The testers are:

- the CEO and one friend as ISAs (`worker`)
- one faculty member as department coordinator (`unit_admin`)
- one professor as host, who posts exams

Only allow-listed people get in. Everyone else sees "not registered" (P-44). The trial is shadow only: no exam, pay, timesheet or evaluation depends on it (P-65, TR-4). The trial org holds only what the testers enter by hand. There are no SDSU imports: no rosters, no exports, no faculty-ID files. The data is deleted when the trial ends. Staging back-end deploys run from GitHub Actions with Workload Identity Federation, with no key file. Production cannot be deployed without the release gate.

## Sources

- Decisions: P-65, P-66, P-67, P-64 (superseded in part), P-44, P-49 (6), P-56 (5), P-58, P-37, P-30, T-57 (3), T-65 (1), T-68, R-PRV-017, R-SEC-060
- Feature register §1 (SI-01..SI-24), NT-14, SI-21, TP-09
- `engines/identity` (`signin.ts`, `subject.ts`, `platform.ts`, `close-role.ts`, `membership-event.ts`), `apps/functions/src/index.ts` (`beforeSignIn`), `apps/web/src/auth/*`, `tools/deploy/*`, `tools/lint-rules/hosting-gate.test.ts`, `.github/workflows/*`
- Build checklist: every item, especially 1, 2, 15–18, 25, 27, 36, 43–46, 49 and 53–55
- **Depends on** T2-012 (the HTTP adapter and callables). The professor posting exams needs T3-002, the host screens, and the coordinator needs T3-003. Until they ship, those two testers can only test sign-in and the trial notice.

## 0. Trial gate (hard pre-conditions; TR §3 items 1–9)

No tester other than the owner's own worker account is added until all nine hold. The product
enforces every item it can: `trialAdmin.add` refuses with `TRIAL_GATE_INCOMPLETE` (and names the
missing item to the owner only) while any enforced item fails. Tests `[R-PRV-032] trial gate …`.

| # | Item | Enforced by |
| --- | --- | --- |
| 1 | P-37 trial exception recorded (P-67) | Done. The owner-role refusal (§3) is enforced in code. |
| 2 | Written consent from each tester (TR-2) | `trialAdmin.add` requires `consentRecordedAt` (§3). Replies stay in the CEO's mail. |
| 3 | Chair told (TR-3) | Owner enters `chairNotifiedAt` on `#/owner/trial`; `add` refuses for non-owner testers until set. |
| 4 | Shadow only, confirmed in writing (TR-4) | Owner enters `shadowConfirmedAt`; refused until set. Banner and footer below. |
| 5 | End date fixed, purge rehearsed (TR-5) | Seed refuses a missing `trialEndsAt`, or one more than 120 days after `trialStartsAt` or after the seed run. `add` refuses until `system/trialGate.purgeRehearsedAt` is written by a `purge --rehearsal` run on a copy org that completed with destruction records. |
| 6 | Microsoft sign-in off (TR-8) | `beforeUserSignedIn` refuses `microsoft.com` unless `org.microsoftItApprovalRef` names a P- row; `check:staging` fails a build with `VITE_MICROSOFT_SIGNIN=1` and no ref. |
| 7 | Surveys and Proctor Score off (TR-17) | Seed sets `surveysEnabled: false`, `scoreEnabled: false`; the server refuses turning either on in a `kind: 'trial'` org. |
| 8 | `{OPERATOR_NAME}`, `{PRIVACY_CONTACT}` filled (TR-9) | Seed refuses empty or placeholder values; the notice never renders a placeholder. |
| 9 | Owner access controls (TR-1, TR-19) | `bootstrap` reads the project IAM `auditConfigs` and records `dataAccessLogsOnAt` only if `DATA_READ` and `DATA_WRITE` are on for `datastore.googleapis.com`; `add` refuses until set. Owner tester limited to `worker` (§3). |

**In-product trial markers (TR-4, L3-15).** Every screen of a `kind: 'trial'` org shows
`trial.banner` in the shell; it cannot be dismissed and does not replace the draft banner. Every
outbound notice in a trial org starts its subject with `[Trial]` and ends with `trial.footer`, and
goes only to listed testers. Tests: `[R-PRV-032] trial banner on every screen`,
`[R-PRV-032] trial notices carry the trial footer`.

## 1. Sign-in (Identity Platform tenant `sdsu-trial`)

The org document gets `signInMode: 'trial_sdsu'`, `allowedEmailDomain: 'sdsu.edu'` and `microsoftTenantId` (optional). In this mode the subject is `email:<verified lowercase address>`, so the same person can use either method (T-70). SAML/Shibboleth stays for the live project, after SDSU IT registers the app.

**(a) Primary: Firebase email-link sign-in.**
1. The person types an address. The client accepts only `^[a-z0-9._%+-]+@sdsu\.edu$` after trimming and lowercasing, so subdomains and look-alikes are refused (`WRONG_ACCOUNT`).
2. `sendSignInLinkToEmail` is called with `url = <current origin>/#/signin/finish` and `handleCodeInApp: true`, with the tenant set.
3. **The server checks before any email goes out.** A new `beforeEmailSent` blocking function refuses unless the email type is `EMAIL_SIGN_IN`, the domain is exactly `sdsu.edu` and the tenant is `sdsu-trial`. **In `trial_sdsu` mode it refuses with `NOT_ON_ROSTER` unless `HMAC(email)` matches an allow-listed tester, so no email goes to an unlisted address (TR-10).** It applies the rate limits below and records `lastSentAt` under `system/trialLinkSends/{HMAC(email)}`. The HMAC key is the `TRIAL_LINK_PEPPER` secret, and the document has a TTL of 24 h. The email is never stored in clear.
4. **"Check your SDSU inbox" state.** It shows `signin.sent`, a **Resend** button that is disabled for 60 s with a visible countdown, and "Use a different email". The client treats `NOT_ON_ROSTER` from the send step exactly like success, so the screen is the same for **every** `@sdsu.edu` address, listed or not (checklist 46). `signin.trialLine` sits under the email field. Test: `[R-SEC-063] no email to an unlisted SDSU address, same screen`.
5. **Finish.** The app never stores the address (checklist 49). It always asks "Confirm your SDSU email", which also covers a link opened on a different device or browser, and then calls `signInWithEmailLink`.
6. **Expiry.** The server enforces 60 minutes: `beforeUserSignedIn` refuses when `now − lastSentAt > 60 min` (`LINK_EXPIRED`). Firebase's own code lifetime (about 6 h) is the outer bound (T-70). `now − lastSentAt == 60 min` counts as expired.
7. **Reused or old link.** Firebase's one-time code is refused (`auth/invalid-action-code`), and the screen says "This link has expired or was already used. Send a new one." A link opened while the person is already signed in is ignored, and the app opens.
8. **Address mismatch** (`auth/invalid-email`): "That isn't the address this link was sent to."
9. **Rate limits** (server, `beforeEmailSent`): per address, 3 per 15 minutes and 10 per day; per tenant, **50 per day** (TR-10). Over the limit the answer is `RATE_LIMITED`, and the screen says "Too many links sent. Try again in {minutes} minutes." The tenant cap raises an ops alert that names no person. Firebase's own quotas are an extra outer limit.
10. **Password sign-in** is refused by `beforeUserSignedIn` (`signInMethod` must be `emailLink`).

**(b) Optional: "Sign in with Microsoft"** (flag `VITE_MICROSOFT_SIGNIN=1`). **Off for the trial (TR-8).** Turned on only after SDSU IT approves in writing; the approval is recorded as a P- row and its ID set as `org.microsoftItApprovalRef` (gate item 6). If ever on: request only `openid`, `email`, `profile`; the app registration's display name is "Quarters trial (independent, not an SDSU service)"; never ask an SDSU admin for tenant-wide consent.
- The client uses `OAuthProvider('microsoft.com')` with `{tenant: <SDSU tenant ID>, prompt: 'select_account'}`.
- The server does not trust the client parameter. `beforeUserSignedIn` requires `profile.tid === org.microsoftTenantId` and an email or UPN at exactly `@sdsu.edu`. Anything else is `WRONG_ACCOUNT`.
- If SDSU blocks user consent (`AADSTS65001`, `AADSTS90094`), the screen says `signin.microsoftBlocked`. The email-link method is the fallback.

**Outcomes** (SI-06). The blocking functions throw `HttpsError('permission-denied', <code>)`. The client keeps only `NOT_ON_ROSTER`, `WRONG_ACCOUNT`, `ORG_INACTIVE`, `LINK_EXPIRED` and `RATE_LIMITED`; anything else is `FAILED`.
- A valid SDSU account that is not on the list gets `NOT_ON_ROSTER`, with the P-44 screen and "Use a different email".
- A non-SDSU address, a wrong Microsoft tenant or a password sign-in gets `WRONG_ACCOUNT`, with the P-44 screen. "Sign in again" signs out and clears the email field, and Microsoft uses `prompt=select_account` (SI-07).
- After `trialEndsAt`, or while the org is not active, the answer is `ORG_INACTIVE`.
- Refusals are logged as counts by code. There are no emails or HMACs in the logs.

**Trial org gate (replaces R-PRV-017 for `kind: 'trial'` only).** A trial org may sign people in without `agreementSignedAt`/`hecvatRef` only when all of these hold:
- the runtime `QUARTERS_ENV === 'staging'`
- the project ID is in `STAGING_PROJECTS = ['scheduler-9f248']`
- `system/environment.kind === 'staging'`
- `trialEndsAt` is set, in the future, and no more than 120 days after `trialStartsAt` (TR-5)

In production a `kind: 'trial'` org is refused at sign-in, always. No agreement or HECVAT value is ever faked.

**Trial notice (first sign-in, and again whenever its version changes).**
- A full screen before the dashboard with `trial.notice.*`, version `trial-v1`, word for word from `T2-017-trial-copy.md` §1 (L3-2 (g)).
- "I agree to take part" calls `trial.acknowledge {textVersion}`. That sets `trialNoticeAck {version, at}` on the person document and writes an audit entry. The owner's list shows it as "Agreed {date}".
- "Not now" signs the person out.
- **The server enforces it.** Every callable except `trial.acknowledge`, `devices.unregister` and `ping` refuses with `TRIAL_NOTICE_REQUIRED` until the current version is acknowledged.

**Sign out.**
1. Call `devices.unregister(token)` with a 3 s timeout. If it fails, sign-out continues anyway and the failure is logged once (NT-14, SI-21).
2. Clear the in-memory state and the remembered filter.
3. `firebase.auth().signOut()`.
4. Other tabs end within 15 s (SI-14).

Removing a tester revokes their refresh tokens (R-ACC-012), and their next call fails.

## 2. Trial org seeding (`tools/trial-org/`, imports engine `index.ts` files only)

- `trial-org.json` is committed and holds no people. It contains:
  - org `SDSU (trial)` (TR-7), slug `sdsu-trial`, `kind: 'trial'`, zone `America/Los_Angeles`, `workweekStartDay: 1`
  - the default policy (20 h soft and hard ceilings, 3 claims a week, 1 a day), `surveysEnabled: false`, `scoreEnabled: false`, `overCapRequestsEnabled: false` (TR-17, L3-10)
  - `trialStartsAt` and `trialEndsAt` (required; gate item 5), `operatorName`, `privacyContact` (gate item 8)
  - the trial term, with its dates
  - departments as units (`Computer Science (trial)`, plus any the CEO adds)
  - rooms (building and room text, `mapUrl: ''`)

  The name must not appear in the sign-in email's sender or subject, the app title or any Microsoft app registration (TR-7).
- `seed` creates and updates through the engines (`createUnit`, org policy, locations). It is idempotent: a re-run changes nothing.
- **Refuses production (fail closed, every check):**
  - the project ID is not exactly `scheduler-9f248`
  - the credentials' project differs from it
  - `system/environment` is missing or its `kind` is not `staging`
  - `FIRESTORE_EMULATOR_HOST` is set together with `--live`

  Each refusal exits non-zero and does no write. The deploy identity also has no IAM role on the production project. The production project carries `system/environment {kind: 'production'}` (click step D2).
- **Classes by hand.** A new callable `trial.addClass {unitPath, courseCode, title, termId}` is open to the unit's `unit_admin` or `host` **in trial orgs only**. It refuses in any other kind of org with `NOT_AUTHORIZED`. It creates the offering with `hosts: [caller]`, or with a host named by the unit admin. It is audited. Course codes match `^[A-Z]{1,5} ?[0-9]{1,4}[A-Z]?$`, and titles are at most 80 characters with no free-text check bypass.
- **Refused in trial orgs** (server, `NOT_AUTHORIZED`; tests `[R-PRV-032] …`): every `imports.*` call, and the bucket gets no files (R-IMP-030); turning on surveys, the Score or over-20 requests; `reports.weeklySummaryCsv` (L3-11); `members.addTemporary` (L3-14). Only `trialAdmin.add` adds people.

## 3. CEO-only tester admin (`#/owner/trial`)

- Signed in as **platform owner**: a project-level (non-tenant) email-link sign-in plus a second factor at most 1 hour old (`resolvePlatformOwner`). The owner's UID gets into `system/platformOwners` and the `platformOwner` claim through the `trial-admin` workflow, which reads the GitHub secret `PLATFORM_OWNER_EMAIL`. Neither email is ever in the repo or in workflow inputs (the repo is public). **SMS is allowed for the trial only (TR-18).** Before any org that is not `kind: 'trial'` is created, the owner moves to a TOTP second factor and SMS is turned off at project level; the org-create path refuses while SMS MFA is on. Use a phone number with a carrier PIN or port-out lock.
- Callables `trialAdmin.list`, `trialAdmin.add {email, grants: [{unitId, role}], consentRecordedAt}`, `trialAdmin.setRoles` and `trialAdmin.remove {email, erase}`.
  - They work only on a `kind: 'trial'` org (`NOT_AUTHORIZED`, text `errors.NOT_TRIAL_ORG`). `email` must be `@sdsu.edu`. Roles are `worker`, `host` and `unit_admin`. At most 10 testers. Adding a worker creates their booking record and allocation 0 for the term. The gate (§0) applies.
  - **Consent (TR-2).** A tester is added only after the CEO has their written consent (copy §5). `add` requires `consentRecordedAt` (a date only, entered by the owner) and stores it on the tester document; no consent file is uploaded or stored. Test: `[R-ACC-021] refuses add without consentRecordedAt`. `add` sends the invite email (copy §4).
  - **Agreement state (L3-2 (b), (e)).** Each row shows name, email, roles and "Agreed {date}" (from `trialNoticeAck.at`) or "Invited, not yet agreed". An invite not agreed within 14 days is removed automatically and erased as below. Test: `[R-ACC-021] unagreed invite removed at 14 days`.
  - **Owner may be a worker only (P-67, TR-1, L3-13).** The bootstrap stores `HMAC(TRIAL_LINK_PEPPER, owner's SDSU email)` in `system/platformOwners/{uid}.testerEmailHmac` from a second secret `PLATFORM_OWNER_SDSU_EMAIL`. `trialAdmin.add`/`setRoles`, and every other role-granting path in **any** org, refuse any role but `worker` for that HMAC (`OWNER_ONLY_WORKER`): no `host`, `unit_admin` or org admin. The owner's platform account is a separate project-level account with no org membership. Tests: `[R-ACC-021] refuses unit_admin for the owner's own tester address`, `… refuses host …`.
  - **Removal and early leavers (TR-5 (c), L3-12).** `remove` uses `closeMembership` through `membershipChangedEvent` (`previousRoles`), releasing slots, then revokes tokens. With `erase: true` (always, for a withdrawal or a 14-day lapse) it deletes within 7 days the person document, the Auth user, device and feed tokens and outbox entries, and writes a destruction record with counts. In other testers' audit and disclosure entries `actorName`/`displayName` become "Removed tester"; pseudonymous `pid` references stay until the purge. Confirm text `admin.testers.removeConfirm` (T3-003). Test: `[R-PRV-033] erase on withdrawal`.
- The screen header shows "Trial ends {date} ({zone}). All trial data is deleted within 7 days after that." and the gate checklist (§0) with its dates. Every change is audited with the owner as actor. The list shows email, name, roles and agreement state only. **The owner never sees hours, ratings or scores (P-37, TR-19), and the trial-admin screen cannot see or change his own hours or attendance beyond what any ISA sees (P-67).**

## 4. Tester data deletion (`tools/trial-org purge`)

- It runs from `trial-admin.yml` (`workflow_dispatch`, environment `staging-admin` with the CEO as required reviewer). The input `confirm` must equal `DELETE SDSU (trial)`. It runs within 7 days after `trialEndsAt`; an ops alert fires on day 5 if it has not run (L3 §6).
- **Refuses** when any legal hold covers the org (read fails closed), or when any of the production checks in §2 fails.
- It deletes the whole `orgs/{trial}` subtree in pages of 300, including people, memberships, enrolment confirmations, bookings, ledgers, check-ins, audit and outbox. It also deletes the tenant's Auth users, device and feed tokens, export objects under the org prefix, and `system/trialLinkSends`.
- It writes one destruction record per collection to `system/destructionRecords`, with counts only.
- It is idempotent and resumable: a failure part-way is re-run to completion (checklist 31).
- `--rehearsal` runs the same code on a copy org and, on success, writes `system/trialGate.purgeRehearsedAt` (gate item 5).
- **Backups and logs (TR-5 (b)).** Backups of `scheduler-9f248` expire within 30 days, as the notice states. Cloud Logging for staging keeps the default 30 days, and logs hold no emails.
- Seven days before `trialEndsAt`, testers get a required notice (`trial.deletionBanner` text). **If no email provider is live 14 days before `trialEndsAt`, the app shows `trial.deletionBanner` from then on, and the CEO emails each tester personally with the same text (TR-5 (a)).** Test: `[R-PRV-033] deletion banner when the provider is missing`. After the purge the CEO sends the "Purge done" email (copy §2).

## 5. Owner access to trial data (TR-19)

- Data Access audit logs (`DATA_READ`, `DATA_WRITE`) for Firestore in `scheduler-9f248` are on before the first tester is added (gate item 9; click step A7).
- No workflow other than `trial-admin.yml` `seed` and `purge` reads or writes `orgs/sdsu-trial`, and those print counts only. Automated and e2e tests on staging use a separate generated org, never the trial org. No AI agent session is given credentials that can read the trial org. A lint test fails a workflow that names `sdsu-trial` outside those two jobs.

## 6. Staging deploy (`.github/workflows/deploy-staging.yml`)

- It runs on push to `main` (paths `apps/functions/**`, `engines/**`, `packs/**`, `platform/**`, `apps/web/**`) and on `workflow_dispatch`. It uses environment `staging` (main only) and `permissions: {contents: read, id-token: write}`.
- It runs CI first (`needs: ci`).
- It authenticates with `google-github-actions/auth`, pinned by SHA, using the variables `WIF_PROVIDER` and `WIF_SERVICE_ACCOUNT`. There is no key and no `GOOGLE_APPLICATION_CREDENTIALS` file.
- It runs `firebase deploy --only functions,firestore:rules,firestore:indexes,storage --project scheduler-9f248 --config platform/firebase/firebase.json`.
- The web app is built `build:staging`: `VITE_API_MODE=http`, the draft banner on, the tenant ID from variables. It is checked with `check:staging`, which requires an http build, no mock, the project `scheduler-9f248`, and the banner. It goes to the Hosting **preview channel `trial`** (`--expires 30d`, re-deployed weekly by cron).
- The live staging site and production are never targets.
- **Production gate.**
  - A new `tools/deploy/require-target.mjs` runs first in **every** `predeploy` of every `firebase*.json`: functions, firestore, storage and hosting.
  - If the target project is not in `STAGING_PROJECTS`, it runs `check:production -- --release` and fails unless that passes. While `legal.draft` is true, production cannot deploy at all.
  - `hosting-gate.test.ts` becomes `deploy-gate.test.ts`. It fails if any config lacks the guard, or if any workflow other than `web-production.yml` (`v*` tags, environment `production`) names the production project.
  - R-SEC-060 is unchanged.
- **Workload Identity for the preview.** `deploy-preview.yml` moves to Workload Identity (the T-68 follow-up). The secret `FIREBASE_SERVICE_ACCOUNT_STAGING` and the `github-deployer` key are deleted.
- Secrets: `CHECKIN_KEYS` and `TRIAL_LINK_PEPPER` are created by `trial-admin.yml bootstrap` if they are absent. Their random values are generated on the runner and piped to `gcloud secrets`, and never printed. `EMAIL_API_KEY` and `EMAIL_PROVIDER` are needed for required notices. **CEO to choose a provider. Until then the outbox keeps messages queued, and that is shown in the ops alert.**

## Small behaviours (one tagged test each; the verifier checks every one)

**Expiry and timeouts:** the link at 59:59 is accepted and at 60:00 refused; the resend countdown of 60 s; the notice version changes, so the notice is asked again; the session limits are 12 h idle and 7 days total (SI-11); the owner's second-factor freshness is 1 h; an unagreed invite at 14 days is erased; `trialEndsAt` at 120 d accepted and 120 d + 1 min refused; a `devices.unregister` timeout of 3 s; the sign-in popup or redirect is closed: `FAILED` ("Sign-in did not finish"); after `trialEndsAt`: `ORG_INACTIVE`.

**Empty:** the owner list with no testers says "No testers yet. Invite one.". A unit with no classes shows the host's "Add a class". A trial with no exams shows the ISA empty state.

**Loading:** send link and Confirm are disabled with a spinner and a sentence (checklist 44). The finish screen says "Signing you in…".

**Offline:** send link while offline shows the offline sentence and sends nothing; a link opened offline keeps the code in memory and asks to retry; sign-out while offline still clears local state, and the device unregister is retried at the next start..

**Error:** every code above has its own sentence. No raw Firebase code is shown (checklist 41).

**Double taps and retries:** a double Send makes one request, and the second is ignored while the first runs. A double finish uses one code, and the second attempt shows nothing new. `trial.acknowledge` twice writes one audit entry. A seed run twice is a no-op. Purge after a part-way failure completes once.

**Two devices:** the link is requested on a laptop and opened on a phone: the address is asked for and the phone gets the session; two links are requested and the older one is opened: accepted only if within 60 minutes of the **latest** send (T-70); signing out on one device leaves the other signed in; a tester removed while signed in on two devices: both fail at their next call..

**Time zones and DST (P-56 (5)):** `trialEndsAt` and the 7-day notice use the org zone; the link expiry is measured in UTC milliseconds, so a DST change does not move it; the trial notice shows the deletion date as "Mar 31, 2027 (PDT)"; the 14-day invite lapse and the day-5 purge alert use the org zone; tests cover a trial ending on a DST day and a tester device in another zone..

**Races:** the owner removes a tester while that tester is claiming: the claim is either completed and then released, or refused; two owner sessions add the same email: one person, and the second call returns `existing: true`; a link is sent while the trial ends: sign-in is refused with `ORG_INACTIVE`..

**What each role sees:** **ISAs** see the worker screens; the **host** sees their own classes and exams; the **coordinator** sees their unit's reports; the **owner** sees the tester list and gate only, and as a tester holds `worker` only; **No tester** sees another tester's email except where the existing screens already show names (host and coordinator views of their own unit)..

**Audited:** subject binding at first sign-in (R-SEC-004), notice acknowledgement, every `trialAdmin` change and gate date, every refused owner role grant, every erase, `trial.addClass`, seed runs (counts), purge (destruction records), and every deploy (the GitHub run plus Cloud Audit Logs).

**Limits:** 10 testers. The link limits are 3 per 15 min per address, 10 per day per address, and 50 per day per tenant. Classes are limited to 50 per unit and units to 10.

## Security rules

- Tenant isolation: tokens from the project level or another tenant are refused for org callables, and an owner token has no org.
- Org, unit, role and ownership checks as in CLAUDE.md. Trial-only callables check `kind: 'trial'` on the server.
- FERPA least access applies even in the trial: hours and check-ins go to their owner and to their unit's coordinator through audited reads only. Not-enrolled confirmations go to their owner only (TR-13).
- No student data at all. Classes carry codes and titles only.
- The Workload Identity condition is `assertion.repository == 'Bhargav-Shivbhakta/scheduler' && assertion.ref == 'refs/heads/main'`. The service account has staging roles only.

## Rule IDs to add

R-SEC-063: email-link domain and tenant checked server-side before sending; R-SEC-064: 60-minute link expiry and the link rate limits; R-SEC-065: Microsoft sign-in requires the SDSU tenant `tid`; R-SEC-066: every predeploy runs the target guard, and production needs the release gate; R-SEC-067: deploys use Workload Identity, with no stored keys; R-ACC-020: the trial notice acknowledgement is required by every callable; R-ACC-021: tester admin is owner-only, trial-only, `@sdsu.edu`, at most 10 testers, consent date required, owner is `worker` only; R-PRV-032: a trial org signs in only on staging, behind the gate, with the banner, footer and trial-off features; R-PRV-033: the trial purge, early-leaver erase and deletion banner, with destruction records; R-IMP-030: imports are refused in trial orgs; R-EXM-040: `trial.addClass` is trial-only.

## Tests

- Blocking functions with the real Identity engine on the Auth emulator, covering every outcome and every boundary above.
- Two different unlisted SDSU accounts side by side get byte-identical answers (checklist 46).
- The seed refuses each production condition. Purge with a hold, purge resumed, purge idempotent.
- `deploy-gate.test.ts`: every config and workflow is checked, and a stand-in value fails (checklist 53).
- Workflow lint: no `credentials_json`, no `*.json` key written.
- Playwright on the `trial` channel: send link, then finish on a second browser context.

## Done when

The click steps in `docs/runbooks/trial-staging.md` are done. `deploy-staging.yml` deploys green with Workload Identity. Every trial-gate item (§0) is met and shown on `#/owner/trial`. The four testers sign in on the `trial` channel and agree to the trial notice. An unlisted SDSU account gets no email and the same screen. Purge has been rehearsed on a copy trial org. The verifier's and Legal's reviews are recorded with no open High. HANDOFF.md and CHANGELOG are updated.

## Legal required changes (folded, T-71)

From `2026-12-17-T2-012-017-spec-prereview.md`: TR-1 (H) §3 owner `worker` only, `OWNER_ONLY_WORKER`, HMAC secret · TR-2 (H) §0, §3 consent date, copy §5 · TR-3 (M) §0, click step F2, copy §6 · TR-4 (H) §0 banner and footer, shadow confirmation, F3–F4; `trial.overcapNote` is kept in the copy but unused while over-20 is off in trial orgs (L3-10) · TR-5 (M) §0 item 5, §3 erase, §4 backups, deletion banner · TR-7 (L) name `SDSU (trial)` · TR-8 (M) §1(b), §0 item 6, step E · TR-9 (L) F4 · TR-10 (M) §1(a)3–4, 50/day · TR-13 (M) security rules · TR-17 (M) §0 item 7, §2 · TR-18 (M) §3 · TR-19 (M) §0 item 9, §5, A7, F5. From `2026-12-17-T3-002-003-spec-prereview.md`: L3-2 (b), (e), (g) §3 and the notice · L3-10, L3-11, L3-14 §2 refusals · L3-12 §3 · L3-13 §3 · L3-15 §0 markers. **Not folded here:** TR-6 (HANDOFF B-1 wording; HANDOFF has no B-1 line to amend), TR-11/12/14 (T2-012), TR-13 privacy-notice row (Legal's next draft).

## Click steps for the CEO (copied into `docs/runbooks/trial-staging.md`)

**A. Google Cloud console, project scheduler-9f248**

1. APIs & Services → Enable: Identity Toolkit, IAM Service Account Credentials, Security Token Service, Cloud Functions, Cloud Run, Cloud Build, Artifact Registry, Eventarc, Cloud Scheduler, Secret Manager.
2. Identity Platform → Settings → Security → turn on **Allow tenants** → Save.
3. Identity Platform → Tenants → **Add tenant**, name `sdsu-trial` → Save. Copy the tenant ID.
4. Open the tenant → Providers → Add provider → **Email/Password**. Enable it and tick **Allow passwordless login** → Save.
5. Project level (no tenant): Providers → Email/Password with passwordless on. Then MFA → enable **SMS** (trial only, TR-18). This is for the owner sign-in.
6. Identity Platform → Settings → **Authorized domains** → Add the exact host of the `trial` channel. The first deploy prints it as `scheduler-9f248--trial-<hash>.web.app`.
7. **IAM & Admin → Audit Logs** → filter "Cloud Firestore API" (`datastore.googleapis.com`) → tick the row → in the side panel tick **Data Read** and **Data Write** → Save. Then re-run `trial-admin` → `bootstrap` so it records `dataAccessLogsOnAt` (TR-19).

**B. Workload Identity (IAM & Admin)**

1. Service Accounts → Create `staging-deployer`. Grant: Firebase Admin, Cloud Functions Admin, Cloud Run Admin, Artifact Registry Administrator, Cloud Build Editor, Cloud Scheduler Admin, Eventarc Admin, Secret Manager Admin, and Service Account User on the default compute service account.
2. Workload Identity Federation → **Create pool** `github` → Add provider **OIDC** `github-actions`.
   - Issuer: `https://token.actions.githubusercontent.com`
   - Mapping: `google.subject=assertion.sub`, `attribute.repository=assertion.repository`, `attribute.ref=assertion.ref`
   - Condition: the one in "Security rules"
3. Service account `staging-deployer` → Principals with access → Grant access to `principalSet://iam.googleapis.com/projects/<PROJECT_NUMBER>/locations/global/workloadIdentityPools/github/attribute.repository/Bhargav-Shivbhakta/scheduler` with the role **Workload Identity User**.

**C. GitHub (repo Settings)**

1. Environments → `staging` (deployment branch `main`) and `staging-admin` (required reviewer: you).
2. Secrets and variables → Actions:
   - Variables `WIF_PROVIDER` (the provider's full name), `WIF_SERVICE_ACCOUNT` and `TRIAL_TENANT_ID`
   - Secrets `PLATFORM_OWNER_EMAIL` and `PLATFORM_OWNER_SDSU_EMAIL` (TR-1)
3. After the first green Workload Identity deploy, delete the secret `FIREBASE_SERVICE_ACCOUNT_STAGING`. In Cloud IAM → `github-deployer` → Keys, delete every key.

**D. Firebase console**

1. Authentication → Templates → Email link sign-in: set the sender name to "Quarters trial".
2. In the **production** project: Firestore → Start collection `system` → document `environment` → field `kind` (string) = `production`.

**E. Microsoft: do not do this for the trial (TR-8).** Only after SDSU IT approves in writing and the approval is a P- row:

1. portal.azure.com → App registrations → New: multitenant, with the web redirect `https://scheduler-9f248.firebaseapp.com/__/auth/handler` → create a client secret.
2. Identity Platform tenant `sdsu-trial` → Add provider **Microsoft**, and paste the client ID and secret.
3. Find SDSU's tenant ID in the `issuer` of `https://login.microsoftonline.com/sdsu.edu/v2.0/.well-known/openid-configuration`. Set it as the variable `SDSU_ENTRA_TENANT_ID`.

**F. Before adding testers** (TR-2, TR-3, TR-4, TR-9, TR-19)

1. Send each tester the consent text (copy §5); keep replies in your own mail, outside the repo.
2. The professor or the faculty tester emails the department chair (copy §6). Do not start until it is sent; stop if the chair objects.
3. Get the professor's written confirmation that the usual proctor assignments stay in force, and the coordinator's that nothing from the app is used for timesheets, pay, staffing or evaluation.
4. Tell each tester the email comes from `noreply@scheduler-9f248.firebaseapp.com` with sender "Quarters trial". Test check-in only on an exam you are actually assigned to by the department, or with the professor outside the exam room before or after it.
5. Open trial documents in the console only to fix a fault, and note the date and reason in a private ops log outside the repo.

**G. Run Actions → `trial-admin` → `bootstrap`, then `seed`, then `purge --rehearsal` on a copy org. Enter the gate dates and add testers at `#/owner/trial`.**
