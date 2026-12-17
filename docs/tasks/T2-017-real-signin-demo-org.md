# T2-017 — Real SDSU sign-in for allow-listed testers, the trial org and the staging deploy

- **Owner:** CTO (spec)
- **Builder:** Development team (Claude Sonnet). The deploy and the click-step runbook go to the Ops team (Sonnet).
- **Verifier:** fresh Opus session. Sign-in, tenant isolation, deploy identity and the production gate are all security-critical.
- **Legal:** pre-review **required before the build**: real SDSU people, SDSU's name, and FERPA-shaped trial data. The tester trial notice is Legal's text, word for word.
- **Status:** specified 2026-12-17, following the CEO's direction of 2026-12-17. That direction supersedes P-64's Google sign-in and its "Demo University" seed. **CTO to record it as a new P- row and to amend the P-64 notes.**

## Goal

A trial on the staging project `scheduler-9f248` with real SDSU accounts. The testers are:

- the CEO and one friend as ISAs (`worker`)
- one faculty member as department coordinator (`unit_admin`)
- one professor as host, who posts exams

Only allow-listed people get in. Everyone else sees "not registered" (P-44). The trial org holds only what the testers enter by hand. There are no SDSU imports: no rosters, no exports, no faculty-ID files. The data is deleted when the trial ends. Staging back-end deploys run from GitHub Actions with Workload Identity Federation, with no key file. Production cannot be deployed without the release gate.

## Sources

- Decisions: P-64 (superseded in part, as above), P-44, P-49 (6), P-56 (5), P-58, P-37, P-30, T-57 (3), T-65 (1), T-68, R-PRV-017, R-SEC-060
- Feature register §1 (SI-01..SI-24), NT-14, SI-21, TP-09
- `engines/identity` (`signin.ts`, `subject.ts`, `platform.ts`, `close-role.ts`, `membership-event.ts`), `apps/functions/src/index.ts` (`beforeSignIn`), `apps/web/src/auth/*`, `tools/deploy/*`, `tools/lint-rules/hosting-gate.test.ts`, `.github/workflows/*`
- Build checklist: every item, especially 1, 2, 15–18, 25, 27, 36, 43–46, 49 and 53–55
- **Depends on** T2-012 (the HTTP adapter and callables). The professor posting exams needs T3-002, the host screens, and the coordinator needs T3-003. Until they ship, those two testers can only test sign-in and the trial notice.

## 1. Sign-in (Identity Platform tenant `sdsu-trial`)

The org document gets `signInMode: 'trial_sdsu'`, `allowedEmailDomain: 'sdsu.edu'` and `microsoftTenantId` (optional). In this mode the subject is `email:<verified lowercase address>`, so the same person can use either method (**CTO to confirm**). SAML/Shibboleth stays for the live project, after SDSU IT registers the app.

**(a) Primary: Firebase email-link sign-in.**
1. The person types an address. The client accepts only `^[a-z0-9._%+-]+@sdsu\.edu$` after trimming and lowercasing, so subdomains and look-alikes are refused (`WRONG_ACCOUNT`).
2. `sendSignInLinkToEmail` is called with `url = <current origin>/#/signin/finish` and `handleCodeInApp: true`, with the tenant set.
3. **The server checks before any email goes out.** A new `beforeEmailSent` blocking function refuses unless the email type is `EMAIL_SIGN_IN`, the domain is exactly `sdsu.edu` and the tenant is `sdsu-trial`. It applies the rate limits below and records `lastSentAt` under `system/trialLinkSends/{HMAC(email)}`. The HMAC key is the `TRIAL_LINK_PEPPER` secret, and the document has a TTL of 24 h. The email is never stored in clear.
4. **"Check your SDSU inbox" state.** It shows the typed address, "Open the link on this device or any other; it works once and expires in 60 minutes", a **Resend** button that is disabled for 60 s with a visible countdown, and "Use a different email". It is the same screen for **every** `@sdsu.edu` address, listed or not, so there is no enumeration (checklist 46).
5. **Finish.** The app never stores the address (checklist 49). It always asks "Confirm your SDSU email", which also covers a link opened on a different device or browser, and then calls `signInWithEmailLink`.
6. **Expiry.** The server enforces 60 minutes: `beforeUserSignedIn` refuses when `now − lastSentAt > 60 min` (`LINK_EXPIRED`). Firebase's own code lifetime (about 6 h) is the outer bound (**CTO to confirm 60 min**). `now − lastSentAt == 60 min` counts as expired.
7. **Reused or old link.** Firebase's one-time code is refused (`auth/invalid-action-code`), and the screen says "This link has expired or was already used. Send a new one." A link opened while the person is already signed in is ignored, and the app opens.
8. **Address mismatch** (`auth/invalid-email`): "That isn't the address this link was sent to."
9. **Rate limits** (server, `beforeEmailSent`): per address, 3 per 15 minutes and 10 per day; per tenant, 300 per day. Over the limit the answer is `RATE_LIMITED`, and the screen says "Too many links sent. Try again in {minutes} minutes." The tenant cap raises an ops alert that names no person. Firebase's own quotas are an extra outer limit.
10. **Password sign-in** is refused by `beforeUserSignedIn` (`signInMethod` must be `emailLink`).

**(b) Optional: "Sign in with Microsoft"** (behind the flag `VITE_MICROSOFT_SIGNIN=1`, off by default).
- The client uses `OAuthProvider('microsoft.com')` with `{tenant: <SDSU tenant ID>, prompt: 'select_account'}`.
- The server does not trust the client parameter. `beforeUserSignedIn` requires `profile.tid === org.microsoftTenantId` and an email or UPN at exactly `@sdsu.edu`. Anything else is `WRONG_ACCOUNT`.
- If SDSU blocks user consent (`AADSTS65001`, `AADSTS90094`), the screen says "SDSU needs to approve Microsoft sign-in. Use the email link instead." The email-link method is the fallback.

**Outcomes** (SI-06). The blocking functions throw `HttpsError('permission-denied', <code>)`. The client keeps only `NOT_ON_ROSTER`, `WRONG_ACCOUNT`, `ORG_INACTIVE`, `LINK_EXPIRED` and `RATE_LIMITED`; anything else is `FAILED`.
- A valid SDSU account that is not on the list gets `NOT_ON_ROSTER`, with the P-44 screen and "Use a different email".
- A non-SDSU address, a wrong Microsoft tenant or a password sign-in gets `WRONG_ACCOUNT`, with the P-44 screen. "Sign in again" signs out and clears the email field, and Microsoft uses `prompt=select_account` (SI-07).
- After `trialEndsAt`, or while the org is not active, the answer is `ORG_INACTIVE`.
- Refusals are logged as counts by code. There are no emails or HMACs in the logs.

**Trial org gate (replaces R-PRV-017 for `kind: 'trial'` only).** A trial org may sign people in without `agreementSignedAt`/`hecvatRef` only when all of these hold:
- the runtime `QUARTERS_ENV === 'staging'`
- the project ID is in `STAGING_PROJECTS = ['scheduler-9f248']`
- `system/environment.kind === 'staging'`
- `trialEndsAt` is in the future and no more than 120 days after `trialStartsAt`

In production a `kind: 'trial'` org is refused at sign-in, always. No agreement or HECVAT value is ever faked.

**Trial notice (first sign-in, and again whenever its version changes).**
- It is a full screen before the dashboard, with Legal's text (`strings.json` `trial.notice.*`, version `trial-v1`). It says:
  - this is a trial
  - the hours shown are not official, and the HR timesheet is the record
  - what is stored: name, SDSU email, role, the exams entered by testers, claims, check-ins, hours, and device tokens if push is on
  - who sees it
  - that the data is deleted when the trial ends, with the date
- "I understand" calls `trial.acknowledge {textVersion}`. That sets `trialNoticeAck {version, at}` on the person document and writes an audit entry.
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
  - org `SDSU — Trial`, slug `sdsu-trial`, `kind: 'trial'`, zone `America/Los_Angeles`, `workweekStartDay: 1`
  - the default policy (20 h soft and hard ceilings, 3 claims a week, 1 a day)
  - `trialStartsAt` and `trialEndsAt`
  - the trial term, with its dates
  - departments as units (`Computer Science (trial)`, plus any the CEO adds)
  - rooms (building and room text, `mapUrl: ''`)

  The display name and the use of "SDSU" go to Legal (**CTO to confirm the name**).
- `seed` creates and updates through the engines (`createUnit`, org policy, locations). It is idempotent: a re-run changes nothing.
- **Refuses production (fail closed, every check):**
  - the project ID is not exactly `scheduler-9f248`
  - the credentials' project differs from it
  - `system/environment` is missing or its `kind` is not `staging`
  - `FIRESTORE_EMULATOR_HOST` is set together with `--live`

  Each refusal exits non-zero and does no write. The deploy identity also has no IAM role on the production project. The production project carries `system/environment {kind: 'production'}` (click step D2).
- **Classes by hand.** A new callable `trial.addClass {unitPath, courseCode, title, termId}` is open to the unit's `unit_admin` or `host` **in trial orgs only**. It refuses in any other kind of org with `NOT_AUTHORIZED`. It creates the offering with `hosts: [caller]`, or with a host named by the unit admin. It is audited. Course codes match `^[A-Z]{1,5} ?[0-9]{1,4}[A-Z]?$`, and titles are at most 80 characters with no free-text check bypass.
- **Imports are refused in trial orgs.** `imports.*` returns `NOT_AUTHORIZED` and the bucket gets no files.

## 3. CEO-only tester admin (`#/owner/trial`)

- Signed in as **platform owner**: a project-level (non-tenant) email-link sign-in plus an SMS second factor, at most 1 hour old (`resolvePlatformOwner`). The owner's UID gets into `system/platformOwners` and the `platformOwner` claim through the `trial-admin` workflow, which reads the GitHub secret `PLATFORM_OWNER_EMAIL`. That email is never in the repo or in workflow inputs, because the repo is public.
- Callables `trialAdmin.list`, `trialAdmin.add {email, grants: [{unitId, role}]}`, `trialAdmin.setRoles` and `trialAdmin.remove`.
  - They work only on a `kind: 'trial'` org.
  - `email` must be `@sdsu.edu`.
  - Roles are `worker`, `host` and `unit_admin`. One person may hold several.
  - There are at most 10 testers.
  - Adding a worker creates their booking record and allocation 0 for the term.
  - Removing someone uses `closeMembership` through `membershipChangedEvent` (`previousRoles`), so their slots are released, and then revokes their tokens.
- Every change is audited with the owner as actor. The list shows email, name and roles only. The owner never sees hours, ratings or scores (P-37).

## 4. Tester data deletion (`tools/trial-org purge`)

- It runs from `trial-admin.yml` (`workflow_dispatch`, environment `staging-admin` with the CEO as required reviewer). The input `confirm` must equal `DELETE SDSU — Trial`.
- **Refuses** when any legal hold covers the org (read fails closed), or when any of the production checks in §2 fails.
- It deletes the whole `orgs/{trial}` subtree in pages of 300, including people, memberships, enrolment confirmations, bookings, ledgers, check-ins, audit and outbox. It also deletes the tenant's Auth users, device and feed tokens, export objects under the org prefix, and `system/trialLinkSends`.
- It writes one destruction record per collection to `system/destructionRecords`, with counts only.
- It is idempotent and resumable: a failure part-way is re-run to completion (checklist 31).
- Seven days before `trialEndsAt`, testers get a required notice saying their data will be deleted on that date.

## 5. Staging deploy (`.github/workflows/deploy-staging.yml`)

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

**Expiry and timeouts:**
- the link at 59:59 is accepted and at 60:00 refused
- the resend countdown of 60 s
- the notice version changes, so the notice is asked again
- the session limits are 12 h idle and 7 days total (SI-11)
- the owner's second-factor freshness is 1 h
- a `devices.unregister` timeout of 3 s
- the sign-in popup or redirect is closed: `FAILED` ("Sign-in did not finish")
- after `trialEndsAt`: `ORG_INACTIVE`

**Empty:** the owner list with no testers says "No testers yet". A unit with no classes shows the host's "Add a class". A trial with no exams shows the ISA empty state.

**Loading:** Send link and Confirm are disabled with a spinner and a sentence (checklist 44). The finish screen says "Signing you in…".

**Offline:**
- Send link while offline shows the offline sentence and sends nothing.
- A link opened offline keeps the code in memory and asks to retry.
- Sign-out while offline still clears local state, and the device unregister is retried at the next start.

**Error:** every code above has its own sentence. No raw Firebase code is shown (checklist 41).

**Double taps and retries:** a double Send makes one request, and the second is ignored while the first runs. A double finish uses one code, and the second attempt shows nothing new. `trial.acknowledge` twice writes one audit entry. A seed run twice is a no-op. Purge after a part-way failure completes once.

**Two devices:**
- The link is requested on a laptop and opened on a phone: the address is asked for and the phone gets the session.
- Two links are requested and the older one is opened: accepted only if within 60 minutes of the **latest** send (**CTO to confirm**).
- Signing out on one device leaves the other signed in.
- A tester removed while signed in on two devices: both fail at their next call.

**Time zones and DST (P-56 (5)):**
- `trialEndsAt` and the 7-day notice use the org zone.
- The link expiry is measured in UTC milliseconds, so a DST change does not move it.
- The trial notice shows the deletion date as "Mar 31, 2027 (PDT)".
- Tests cover a trial ending on a DST day and a tester device in another zone.

**Races:**
- The owner removes a tester while that tester is claiming: the claim is either completed and then released, or refused.
- Two owner sessions add the same email: one person, and the second call returns `existing: true`.
- A link is sent while the trial ends: sign-in is refused with `ORG_INACTIVE`.

**What each role sees:**
- **ISAs** see the worker screens.
- The **host** sees their own classes and exams.
- The **coordinator** sees their unit's reports.
- The **owner** sees the tester list only.
- **No tester** sees another tester's email except where the existing screens already show names (host and coordinator views of their own unit).

**Audited:** subject binding at first sign-in (R-SEC-004), notice acknowledgement, every `trialAdmin` change, `trial.addClass`, seed runs (counts), purge (destruction records), and every deploy (the GitHub run plus Cloud Audit Logs).

**Limits:** 10 testers. The link limits are 3 per 15 min per address, 10 per day per address, and 300 per day per tenant. Classes are limited to 50 per unit and units to 10.

## Security rules

- Tenant isolation: tokens from the project level or another tenant are refused for org callables, and an owner token has no org.
- Org, unit, role and ownership checks as in CLAUDE.md. Trial-only callables check `kind: 'trial'` on the server.
- FERPA least access applies even in the trial: hours, check-ins and confirmations go to their owner and to their unit's coordinator through audited reads only.
- No student data at all. Classes carry codes and titles only.
- The Workload Identity condition is `assertion.repository == 'Bhargav-Shivbhakta/scheduler' && assertion.ref == 'refs/heads/main'`. The service account has staging roles only.

## Rule IDs to add

- R-SEC-063: email-link domain and tenant checked server-side before sending
- R-SEC-064: 60-minute link expiry and the link rate limits
- R-SEC-065: Microsoft sign-in requires the SDSU tenant `tid`
- R-SEC-066: every predeploy runs the target guard, and production needs the release gate
- R-SEC-067: deploys use Workload Identity, with no stored keys
- R-ACC-018: the trial notice acknowledgement is required by every callable
- R-ACC-019: tester admin is owner-only, trial-only, `@sdsu.edu`, at most 10 testers
- R-PRV-032: a trial org signs in only on staging
- R-PRV-033: the trial purge with destruction records
- R-IMP-030: imports are refused in trial orgs
- R-EXM-040: `trial.addClass` is trial-only

## Tests

- Blocking functions with the real Identity engine on the Auth emulator, covering every outcome and every boundary above.
- Two different unlisted SDSU accounts side by side get byte-identical answers (checklist 46).
- The seed refuses each production condition. Purge with a hold, purge resumed, purge idempotent.
- `deploy-gate.test.ts`: every config and workflow is checked, and a stand-in value fails (checklist 53).
- Workflow lint: no `credentials_json`, no `*.json` key written.
- Playwright on the `trial` channel: send link, then finish on a second browser context.

## Done when

- The click steps in `docs/runbooks/trial-staging.md` are done.
- `deploy-staging.yml` deploys green with Workload Identity.
- The four testers sign in on the `trial` channel and see the trial notice. An unlisted SDSU account sees "not registered".
- Purge has been rehearsed on a copy trial org.
- The verifier's and Legal's reviews are recorded with no open High.
- HANDOFF.md and CHANGELOG are updated.

## Click steps for the CEO (copied into `docs/runbooks/trial-staging.md`)

**A. Google Cloud console, project scheduler-9f248**

1. APIs & Services → Enable: Identity Toolkit, IAM Service Account Credentials, Security Token Service, Cloud Functions, Cloud Run, Cloud Build, Artifact Registry, Eventarc, Cloud Scheduler, Secret Manager.
2. Identity Platform → Settings → Security → turn on **Allow tenants** → Save.
3. Identity Platform → Tenants → **Add tenant**, name `sdsu-trial` → Save. Copy the tenant ID.
4. Open the tenant → Providers → Add provider → **Email/Password**. Enable it and tick **Allow passwordless login** → Save.
5. Project level (no tenant): Providers → Email/Password with passwordless on. Then MFA → enable **SMS**. This is for the owner sign-in.
6. Identity Platform → Settings → **Authorized domains** → Add the exact host of the `trial` channel. The first deploy prints it as `scheduler-9f248--trial-<hash>.web.app`.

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
   - Secret `PLATFORM_OWNER_EMAIL`
3. After the first green Workload Identity deploy, delete the secret `FIREBASE_SERVICE_ACCOUNT_STAGING`. In Cloud IAM → `github-deployer` → Keys, delete every key.

**D. Firebase console**

1. Authentication → Templates → Email link sign-in: set the sender name to "Quarters trial".
2. In the **production** project: Firestore → Start collection `system` → document `environment` → field `kind` (string) = `production`.

**E. Optional: Microsoft**

1. portal.azure.com → App registrations → New: multitenant, with the web redirect `https://scheduler-9f248.firebaseapp.com/__/auth/handler` → create a client secret.
2. Identity Platform tenant `sdsu-trial` → Add provider **Microsoft**, and paste the client ID and secret.
3. Find SDSU's tenant ID in the `issuer` of `https://login.microsoftonline.com/sdsu.edu/v2.0/.well-known/openid-configuration`. Set it as the variable `SDSU_ENTRA_TENANT_ID`.

**F. Run Actions → `trial-admin` → `bootstrap`, then `seed`. Then add testers at `#/owner/trial`.**
