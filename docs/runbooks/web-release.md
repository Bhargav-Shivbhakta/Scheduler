# Runbook — releasing the web app

The worker web app (`apps/web`) reaches production only through Firebase Hosting. Every route to Hosting runs the release gate first (decision T-65, rule R-SEC-060).

## The gate

`firebase.json` has a hosting `predeploy` that runs, in order:

1. `pnpm --filter @scheduler/web build:production` (`VITE_API_MODE=http`): a build with no mock sign-in, mock server or mock device token.
2. `pnpm --filter @scheduler/web check:production -- --release`: fails the deploy if
   - any mock code is in `apps/web/dist`;
   - `legal.draft` is `true` in `apps/web/src/legal-config.json`;
   - the operator or privacy contact there is still a placeholder;
   - `VITE_UNIVERSITY_NAME` is empty or a stand-in such as "Example University".

If the check fails, `firebase deploy` stops before anything is uploaded.

## The normal route (CI)

1. Legal and the CEO supply the real operator and privacy-contact details; a pull request sets `draft: false` and the real values in `legal-config.json`.
2. A maintainer sets the repository variables `UNIVERSITY_NAME`, `FUNCTIONS_URL` and `FIREBASE_PROJECT_ID`, and the secret `FIREBASE_TOKEN` on the `production` environment.
3. The `production` environment must have required reviewers (repository settings, Environments). This is a setting, not a file; check it before the first release.
4. Push a tag `vX.Y.Z`. `.github/workflows/deploy-web.yml` runs `web-production` with the release check, waits for the reviewer's approval, then runs `firebase deploy --only hosting`.

There is no deploy on a pull request or on a merge to main.

## Deploying from a laptop

`firebase deploy` from a laptop runs the same `predeploy` from `firebase.json`, so the gate still applies. Set the same values in your shell first:

```
export VITE_UNIVERSITY_NAME="<the university's real name>"
export VITE_FUNCTIONS_URL="<the production functions address>"
firebase deploy --only hosting --project <project id>
```

Do not use `--force`, do not edit `firebase.json` to drop the `predeploy`, and do not pass `--only` something else to skip hosting hooks. A deploy that skips the gate is a policy breach: tell the CTO.

## Until then

A production build cannot sign anyone in: the Firebase Auth adapter is not built (`auth/unconfigured-auth.ts`), and the legal details are placeholders. The gate is expected to fail on a tag today.
