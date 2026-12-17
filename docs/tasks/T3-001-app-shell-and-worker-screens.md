# T3-001: App shell and worker screens

- **Owner:** CTO (spec)
- **Builder:** Development team (Claude Sonnet)
- **Verifier:** fresh Sonnet session (routine UI), plus an accessibility and security pass. The sign-in screens get the Opus verifier.
- **Legal:** review of the screen copy and the notice screens.
- **Status:** specified 2026-12-16. Runs in parallel with the T2 engines (CEO, 2026-12-16).

## Goal

The installable web app (PWA) shell, plus every screen a worker uses. It must look and feel like the approved design system: Apple-like glass, per-university themes, SDSU first. It must work on every screen from a flip phone to a TV with no text overflow (P-22–P-24, P-32, P-33).

Screens talk only to Cloud Functions callables through a typed client. The browser never writes to Firestore. While T2-008 to T2-011 are still being built, the screens run against a mock server that implements the documented API contracts exactly, including every error code.

## Sources

- **Design system:** the snapshot in `design-system/` and the live artifact. Use its tokens, components and themes only; do not invent styles.
- **Design pack:** API contracts and the error table (every code needs a worker-facing message), security rules model, and privacy controls.
- **Plan & Spec:** the worker journeys.
- **Decisions:** P-21..P-24, P-30, P-32, P-33, P-38, P-39, T-17, T-34..T-39 (claim "a spot in this event"; first come, first served; rate limit), and P-40.
- **Rules:** area **R-UX**, plus R-SEC rules for session handling and R-PRV rules for screens.
- **Checklist:** `docs/process/build-checklist.md`, the items that apply to UI. Never log or display anything sensitive. No free text. Exact codes, not vague errors.

## Build (`apps/web`)

1. **Shell**
   - Sign-in through the university's own login (Identity), with session expiry handling.
   - Theme by org; light and dark.
   - Navigation and offline page.
   - PWA install: iPhone home screen, Android.
   - Push permission asked only after an explicit tap.
2. **API client**
   - Typed callables.
   - A mock server for development and tests that returns every documented error code.
   - Each code maps to a fixed, neutral message.
   - Retries on BUSY_RETRY follow the server contract and never exceed the rate limit.
3. **Worker screens**
   - **Open exams:** a list. The claim button reads "Claim a spot" (claimAny). Results: assigned, full, busy try again, and each refusal with its reason.
   - **My slots:** drop, with the late-drop warning before confirming.
   - **Hold for survey:** shown only while the survey switch is on.
   - **Over-20 request:** two-step confirmation with the fixed text; shows the expiry time.
   - **Busy times:** add and remove, times only, never a reason field.
   - **Check-in:** enter or scan your own code.
   - **My hours:** this week's credit, labelled "credit, not a timesheet".
   - **Notifications settings:** required notices cannot be switched off.
   - **Calendar feed:** create and revoke the private link.
4. **Accessibility and layout**
   - WCAG 2.1 AA: axe clean, 200% zoom, keyboard, screen-reader labels, 44 px touch targets, reduced motion.
   - Every viewport from the design system's gallery (bp-xs to bp-tv), tested in CI with Playwright like the existing a11y job.
5. **Privacy on screen**
   - No other worker's name or ID anywhere on worker screens.
   - Lock-screen push text carries no names, hours or FERPA data.
   - Error messages never reveal another person's data.

## Constraints

- Follow CLAUDE.md.
- React and Vite, as scaffolded.
- No new UI dependencies without a pinned version, and only if the design system lacks the component.
- Copy is in one strings file, so Legal can review it.
- Branch `phase3/t3-001-worker-screens`, worktree `/home/claude/wt-t3-001`.
- Coordinator, host and admin screens are T3-002 and T3-003.

## Done when

- `pnpm check` and CI pass, including a11y on every viewport.
- Each screen is tested against the mock server for every error code.
- Verifier approves; Legal copy review recorded.
- Screenshots of each screen at three sizes are attached to the PR for CEO review.
