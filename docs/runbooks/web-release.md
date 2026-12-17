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

## Who may deploy (T-67)

- **Hosting deploy rights belong only to the CI service account** that the `production` environment uses. No person's account holds the Firebase Hosting Admin role on the production project.
- **`firebase hosting:clone`, console rollbacks and release changes in the Firebase console are restricted to the project owner.** They skip the gate, so the owner uses them only to undo a bad release, and tells the CTO the same day.
- The rest of this page's laptop route is for the owner's emergencies and for staging projects.

## `VITE_API_MODE=http`

The build mode that makes a production build. `build:production` sets it. Anything else (including unset, the default for development and tests) builds the mock server and mock sign-in in, and the gate fails with "VITE_API_MODE is not http". Set it yourself only if you run `vite build` by hand: `VITE_API_MODE=http pnpm --filter @scheduler/web build`.

## Operator wording and product name

Until a company exists, the operator named on the legal pages is the founder acting as an individual (P-58). `legal.operator` and `legal.privacyContact` stay placeholders until Legal supplies the real wording, and the gate fails while either is a placeholder or `legal.draft` is true; the "Draft — not for use with real data" banner shows for as long as `legal.draft` is true (R-UX-051). The product name stays behind the `PRODUCT_NAME` placeholder until a lawyer clears the trademark (P-62); do not write the name into the app by hand.

## Deploying from a laptop (owner only)

`firebase deploy` from a laptop runs the same `predeploy` from `firebase.json`, so the gate still applies. Set the same values in your shell first:

```
export VITE_UNIVERSITY_NAME="<the university's real name>"
export VITE_FUNCTIONS_URL="<the production functions address>"
firebase deploy --only hosting --project <project id>
```

Do not use `--force`, do not edit `firebase.json` to drop the `predeploy`, and do not pass `--only` something else to skip hosting hooks. A deploy that skips the gate is a policy breach: tell the CTO.

## Until then

A production build cannot sign anyone in: the Firebase Auth adapter is not built (`auth/unconfigured-auth.ts`), and the legal details are placeholders. The gate is expected to fail on a tag today.
