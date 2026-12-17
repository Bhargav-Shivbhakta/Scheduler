# apps/web: installable app shell and worker screens (T3-001)

React and Vite PWA. Task spec: `docs/tasks/T3-001-app-shell-and-worker-screens.md`. Coordinator, host and admin screens are T3-002 and T3-003.

## Layout

| Path | What |
| --- | --- |
| `src/strings.json`, `src/copy.ts` | All user-facing copy, in one file, for Legal review. Screens hold no sentences. |
| `src/ds/` | Bridge to `design-system/`: loads its bundle and CSS, `tokens.css` (generated: `pnpm --filter @scheduler/web tokens`), `app.css` (layout from tokens only). |
| `src/api/` | Typed callables client (`client.ts`), HTTP transport (`transport.ts`), typed errors and their fixed sentences (`errors.ts`), claim rate limiter, and the mock server (`mock/`). |
| `src/auth/` | Session rules (12 h inactivity, 7 days total, per-org), theme choice, sign-in screen, mock sign-in. |
| `src/app/` | App root, shell, navigation, routes, hooks. |
| `src/screens/` | One file group per worker screen. |
| `e2e/` | Playwright: screens, every error code, viewports, a11y. |

The browser never writes to Firestore. Every call is a callable through `api/client.ts`.

## Running against the mock server

`VITE_API_MODE=mock` is the default. Switches in the page address (mock only):

| Switch | Effect |
| --- | --- |
| `mockFail=slots.claim:SLOT_TAKEN:1[:reason]` | Fail the next calls of a callable with a typed code (repeat the parameter for more). |
| `mockOrg=default` | Product theme instead of the SDSU theme. |
| `mockSurveys=1` | Survey switch on and one survey pending (shows the hold). |
| `mockSignIn=NOT_ON_ROSTER` | Sign-in refusal (`ORG_INACTIVE`, `FAILED` too). |

In tests, `window.__schedulerMock.failNext(name, code)` does the same at run time.
For the real backend set `VITE_API_MODE=http` and `VITE_FUNCTIONS_URL`. The sign-in provider is still the mock one: the Firebase Auth adapter for the university sign-in needs the Firebase SDK, which this task did not add.

## API assumptions (engines T2-008 to T2-011 are not merged)

1. `slots.claim` takes `{eventPath, overCap?}` (claim "a spot in this event", T-36), not a slot path.
2. `slots.listOpen` returns `{exams, surveysEnabled, pendingSurveys}`; each exam has a `holdSlotPath` for survey holds.
3. New read callables the design pack does not list: `slots.listMine`, `busy.list`, `hours.mine`, `prefs.get`, `calendar.revoke`.
4. Over-20: the first claim returns `NEEDS_HOUR_REASON` with the worker's own numbers and the expiry (`details.overCap`); the second sends `overCap: {reasonCode, otherCampusJob, confirmedMaxGradingMinutes}` and returns `state: 'requested'` with `expiresAt` (P-40). Reason codes are the four from the T2-008 Legal pre-review.
5. Errors arrive as the callable error with the typed code in `error.message` and details in `error.details` (`reason`, `similar`, `retryAfterMs`, `overCap`).
6. `NOT_ELIGIBLE` and `HOLD_NOT_ALLOWED` carry their reason in `details.reason` (Rules reason codes, `NO_PENDING_SURVEY`, `OUTSIDE_WINDOW`, `ALREADY_HOLDING`, `DAILY_LIMIT`).
7. `attendance.checkIn` takes `{eventPath, code}`; a QR code carries the 6 digits (read with the browser's `BarcodeDetector` where present).
8. Drops show a late warning from `lateFrom` on each slot (the 24 hour policy value).

## Design-system gaps

- `SlotCard` hard-codes "Claim slot" and "slots left". Worker screens need "Claim a spot" (T-36), so the exam card is built from the same card classes, `Button` and `StatusBadge`. Suggested fix: a `claimLabel` prop.
- No `Select` component: the weekday picker uses `<select class="sc-input">` with the design system's field classes.
- Geist is not loaded (Google Fonts would be a third-party request); the system font stack applies.
