# Runbook — setting up the staging trial (CEO click steps)

For task T2-017 (decision T-74). Project: `scheduler-9f248` (staging only). Do these steps in order.
Nothing here touches production. Replace `<PROJECT_NUMBER>` with the number shown on the Google Cloud
console home page for `scheduler-9f248`.

**Status of the tooling.** The back end (sign-in checks, tester admin, notice, purge logic) and the
staging deploy workflow are built. These parts are **not built yet**, so steps marked ⛔ cannot be
done until they ship: the `trial-admin` workflow (`bootstrap`, `seed`, `purge`), the web email-link
and notice screens, and `#/owner/trial`. See `HANDOFF.md`.

## A. Google Cloud console, project scheduler-9f248

1. APIs & Services → Library → enable each of: Identity Toolkit, IAM Service Account Credentials,
   Security Token Service, Cloud Functions, Cloud Run, Cloud Build, Artifact Registry, Eventarc,
   Cloud Scheduler, Secret Manager.
2. Identity Platform → Settings → Security → turn on **Allow tenants** → Save.
3. Identity Platform → Tenants → **Add tenant**, name `sdsu-trial` → Save. Copy the tenant ID.
4. Open the tenant → Providers → Add provider → **Email/Password**. Enable it and tick **Allow
   passwordless login** → Save.
5. Project level (outside any tenant): Providers → Email/Password with passwordless on. Then
   Settings → MFA → enable **SMS** (trial only, TR-18). This is for your owner sign-in. Use a phone
   number with a carrier PIN or port-out lock.
   **Then do the same inside the `sdsu-trial` tenant:** Identity Platform → Tenants → `sdsu-trial` →
   Settings → MFA → enable **SMS** and set it to **Optional**. The app forces the coordinator and
   any professor tester to enrol a phone at first sign-in (R-SEC-068); ISAs (workers) never see it.
6. Identity Platform → Settings → **Authorized domains** → add the exact host of the web preview
   once it exists (it is printed by the first web deploy, `scheduler-9f248--trial-<hash>.web.app`;
   run Actions → `deploy-trial-web` once to get it).
7. IAM & Admin → **Audit Logs** → filter "Cloud Firestore API" (`datastore.googleapis.com`) → tick
   the row → in the side panel tick **Data Read** and **Data Write** → Save. (Gate item 9, TR-19.)
8. Secret Manager → **Create secret** `TRIAL_LINK_PEPPER`. Value: 32 random characters from a
   password generator. The same value goes into the GitHub `staging-admin` secret in step H1 and
   nowhere else. (Only the functions that grant a role bind it; create it by hand.)
9. Backups: Firestore → Disaster recovery. Confirm no backup schedule exists for the staging
   database, or that every backup expires within 30 days (the notice promises 30).

## B. Workload Identity (IAM & Admin)

1. Service Accounts → **Create** `staging-deployer`. Grant these roles: Firebase Admin, Cloud
   Functions Admin, Cloud Run Admin, Artifact Registry Administrator, Cloud Build Editor, Cloud
   Scheduler Admin, Eventarc Admin, Secret Manager Admin, and **Service Account User** on the
   default compute service account. Grant it nothing on any other project.
2. Workload Identity Federation → **Create pool** `github` → Add provider → **OIDC** `github-actions`.
   - Issuer: `https://token.actions.githubusercontent.com`
   - Attribute mapping: `google.subject=assertion.sub`, `attribute.repository=assertion.repository`,
     `attribute.ref=assertion.ref`
   - Attribute condition:
     `assertion.repository == 'Bhargav-Shivbhakta/Scheduler' && assertion.ref == 'refs/heads/main'`
     The repository name is case-sensitive: `Scheduler` with a capital S, exactly as GitHub shows it.
     With any other spelling every deploy is refused.
3. Service Accounts → `staging-deployer` → Principals with access → **Grant access**. Principal:
   `principalSet://iam.googleapis.com/projects/<PROJECT_NUMBER>/locations/global/workloadIdentityPools/github/attribute.repository/Bhargav-Shivbhakta/Scheduler`
   Role: **Workload Identity User**.
4. Copy the provider's full name (`projects/<PROJECT_NUMBER>/locations/global/workloadIdentityPools/github/providers/github-actions`).

## C. GitHub (repo Settings)

1. Settings → Environments → **New environment** `staging`. Deployment branches: **Selected
   branches** → `main` only. Required reviewers: you.
2. Settings → Secrets and variables → Actions → **Variables** → add:
   - `WIF_PROVIDER` = the provider's full name from B4
   - `WIF_SERVICE_ACCOUNT` = `staging-deployer@scheduler-9f248.iam.gserviceaccount.com`
   - `TRIAL_TENANT_ID` = the tenant ID from A3
3. Do **not** add any secret for the deploy. There is no key and no token. (`deploy-staging.yml`
   fails its test if one appears.)
4. After the first green deploy: delete the secret `FIREBASE_SERVICE_ACCOUNT_STAGING` if it exists,
   and in IAM → Service Accounts → `github-deployer` → Keys delete every key.

## D. Run the first deploy

1. GitHub → Actions → **Deploy staging back end** → Run workflow → branch `main`.
2. Approve the `staging` environment when it asks. It runs CI, then deploys functions, Firestore
   rules and indexes, and storage rules to `scheduler-9f248`. It never deploys hosting.
3. If it fails on "permission", re-check B1 and B3. If it fails on "workload identity", re-check the
   B2 condition and the `WIF_PROVIDER` value.

## E. Firebase console

1. Authentication (the tenant `sdsu-trial`) → Templates → **Email link sign-in**: set the sender
   name to `Quarters trial`.
2. In the **production** project (if one exists): Firestore → Start collection `system` → document
   `environment` → field `kind` (string) = `production`. In **scheduler-9f248** the same document
   must say `kind` = `staging`. Sign-in for the trial refuses any project where it is not `staging`.

## F. Microsoft sign-in: do not do this for the trial (TR-8)

Only after SDSU IT approves in writing and the approval is a decision row `P-<n>`. Until then leave
the Microsoft provider off and leave `VITE_MICROSOFT_SIGNIN` unset.

## G. Before adding testers (TR-2, TR-3, TR-4, TR-9, TR-19)

1. Send each tester the consent text (`docs/tasks/T2-017-trial-copy.md` §5). Keep their replies in
   your own mail, outside the repo.
2. The professor or the faculty tester emails the department chair (same file, §6). Do not start
   until it is sent. Stop if the chair objects.
3. Get the professor's written confirmation that the usual proctor assignments stay in force, and
   the coordinator's written confirmation that nothing from the app is used for timesheets, pay,
   staffing or evaluation.
4. Tell each tester the sign-in email comes from `noreply@scheduler-9f248.firebaseapp.com` with
   the sender name "Quarters trial". Test check-in only on an exam the department really assigned
   you to, or with the professor outside the room before or after it.
5. Open trial documents in the console only to fix a fault, and note the date and reason in a
   private log outside the repo.

## H. Create the trial org, then add testers

1. GitHub → Settings → Environments → add `staging-admin` with you as required reviewer. In that
   environment add two **secrets**: `TRIAL_LINK_PEPPER` (the identical value as in step A8: it lives only in these two places) and
   `PLATFORM_OWNER_SDSU_EMAIL` (your own @sdsu.edu address). The `bootstrap` run stores only the
   HMAC of that address in `system/platformOwners.testerEmailHmacs`; until it has run, **every**
   role other than worker is refused in every organization, and trial gate item 9 stays shut.
   Also create a second Identity Platform tenant `sdsu-trial-rehearsal` (same settings as A3) and
   add the repository variables `TRIAL_REHEARSAL_TENANT_ID`, `TRIAL_ORG_ID` (`sdsu-trial`) and
   `DATA_ACCESS_LOGS_ON` (the date you switched on step A7, e.g. `2026-12-18`). Add the
   repository variables `TRIAL_TENANT_ID` (from step A3), `TRIAL_STARTS`, `TRIAL_ENDS` (ISO times,
   at most 120 days apart), `OPERATOR_NAME`, `PRIVACY_CONTACT`, `FUNCTIONS_URL`, `UNIVERSITY_NAME`, and the public web
   settings `FIREBASE_API_KEY` (Project settings → Web app), `FIREBASE_AUTH_DOMAIN` and
   `APPCHECK_SITE_KEY` (App Check → reCAPTCHA key); the trial web deploy fails without them.
2. Actions → `trial-admin` → run `bootstrap`, then `seed` (approve `staging-admin` each time). Then
   run `bootstrap`, `seed` with **rehearsal** ticked to make the copy org in the rehearsal tenant, and `purge` with
   **rehearsal** ticked and `confirm` = `DELETE SDSU (trial)` (gate item: purge rehearsed).
3. Enter the gate dates (chair told, shadow confirmed) and add each tester with the date their
   consent arrived: `trialAdmin.setGateDate`, `trialAdmin.add` (and `trialAdmin.list/setRoles`).
   The screen for these, `#/owner/trial`, is not built yet (⛔ round 3, needs T2-012). `trialAdmin.add`
   refuses with the number of any gate item that is still missing.
4. The owner's own sign-in must be a worker only; the server refuses any other role for your SDSU
   address in every organization.
5. Actions → `deploy-trial-web` publishes the web app to the `trial` channel (expires in 30 days;
   it is refreshed every Monday).

## H2. Production release step (before the first production deploy)

Production host and admin grants depend on this step; do it before the first deploy there.

1. Create the secret `TRIAL_LINK_PEPPER` in the production project (same rules as step A8).
2. Run the `owner-list` action. It writes the HMAC of your SDSU address and the canary
   (`pepperCanary`) next to it. Until both exist, every role other than worker is refused.
3. Nothing to type: the release workflow (`deploy-web.yml`) runs `owner-list-verify` against the
   release project first (environment `production`: secret `TRIAL_LINK_PEPPER`, variables
   `FIREBASE_PROJECT_ID`, `WIF_PROVIDER`, `WIF_SERVICE_ACCOUNT`). It fails unless the list exists and the
   canary matches the pepper there, and hands its proof (`ok`, project, time) to the release gate.
4. `check:production -- --release` fails unless that proof is for the release project, passed, and
   is under 24 hours old. A typed date is not accepted.
5. If the pepper is ever changed, run step 2 again (step 2); until then every non-worker grant and the
   owner sign-in refuse and the log line `OWNER_LIST_UNHEALTHY` fires (set an alert on it).

6. The privacy contact has one source: the repository variable `PRIVACY_CONTACT`. The same text
   must be committed as `privacyContact` in `apps/web/src/legal-config.json`; the release gate
   fails if the function setting, the web build setting and that file differ or any is a placeholder.

Production constraint: `beforeEmailSent` refuses project-level (no tenant) email outside staging
and any email for a tenant that is not a trial tenant, so production cannot send sign-in links
until a later task lifts it on purpose.

## I. End of the trial

1. Seven days before `trialEndsAt` testers see the deletion notice. If no email provider is live
   14 days before, the app shows it from then and you email each tester yourself (same text).
2. Within 7 days after `trialEndsAt`: Actions → `trial-admin` → `purge`, input `confirm` =
   `DELETE SDSU (trial)`, approve `staging-admin`. Then send the "Purge done" email
   (`docs/tasks/T2-017-trial-copy.md` §2).
