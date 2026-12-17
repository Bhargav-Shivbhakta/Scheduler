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

## Round 2 (verifier, Legal and CEO changes)

- **Design system changes** (update the live design-system artifact to match; all under `design-system/project/`):
  - `components/bundle.js`, `components/bundle.css`, `components/index.d.ts`: `SlotCard` gets `actions` (the action slot: label, handler, `disabled`, `variant`, `ariaLabel`), `place` (pin icon, text, Map link), `courseCode` and `courseTone` (chip and left stripe), `children`, optional `slotsLeft` and `room`, and `statusLabel`; `StatusBadge` gets `label`; new `pin` and `external` icons; new `.sc-card__place`, `.sc-card__map`, `.sc-card--course`, `.sc-chip` styles. The old `onClaim` still works.
  - `components/SlotCard/README.md`, `components/StatusBadge/README.md`: documented.
  - `tokens.json`: one new token, `course-placeholder` (placeholder until the course palette is approved). `--course-1` to `--course-8` fall back to it.
- **Tabs and menus** use Lucide icons inlined from `lucide-static@0.469.0` (`src/app/icon-data.ts`), drawn in `currentColor`, always with a word. Labels are one line ("Check-in", "Hours"); `wrappedLabels` in `e2e/layout-checks.ts` asserts it at all 13 viewports.
- **Location** comes from the organization's locations data (`ExamLocation` with `mapUrl` on each exam and slot; the mock has `LOCATIONS`). **Course colour** slot is `courseTone(courseCode)` (stable hash, 1 to 8).
- **Added callables (assumptions):** `slots.resolveMove` (keep with the over-20 confirmation, or release), `attendance.contest` (ask for a correction), `slots.listMine` also returns `outcomes`; `slots.claim` takes `notEnrolledConfirmed` and may answer `NOT_ENROLLED_CONFIRMATION_REQUIRED` (P-42); `slots.listOpen` returns the worker's `units` and a `unit` on each exam; `hours.mine` returns `units` (P-43); `overCap.confirmationTextVersion` is sent and checked (C-13); a request is cancelled with `slots.drop`; a slot may carry `change` (P-44).
- **Mock switches:** `mockScenario=outcomes|nocheckin|moved|changed|enrolment`, `mockAccount=<address>` (`isa@example.edu` is the only rostered account; other `@example.edu` accounts get `NOT_ON_ROSTER`; anything else gets `WRONG_ACCOUNT`).
- **Open for Legal or the CEO:** the privacy, FERPA and accessibility pages are marked `legal.draft` ("draft pending Legal"); `{operator}`, `{university}` and `{privacyContact}` use placeholders in `strings.json` under `legal`; copy with no Legal text yet: `enrol.*`, `filters.*`, `hours.byUnit`/`unitLine`/`unitsNote`/`totalAll`, `slots.changed*`, `slots.correctionSent`, `overcap.released`/`withdrawn`. C-15 (urgent staffing alerts stay unmutable) waits for the CEO.
- Sign-in sessions live in memory only (checklist 33); the theme and the last exam filter are the only things kept on the device.

### Round 2, part 2 (P-46 to P-48, L10-9)

- Add to calendar (`AddToCalendar.tsx`, `calendar-links.ts`): Apple Calendar uses a `.ics` blob. Event text holds only class, exam, room and times.
- QR check-in (`Scan.tsx`, `scan-text.ts`): uses the browser `BarcodeDetector`; no support, denied permission or 15 s without a code switches to the PIN input. `CodeInput` is not in the design-system snapshot, so the PIN uses `TextField`.
- Punch note (`PunchNote.tsx`, `punch.ts`): per T-52 it never shows minutes and never fills a time field; the Legal helper line sits beside every Copy button.
- Device re-registration (`app/device.ts`): a `PushPort` mock stands in for the FCM token source; `devices.register` is `TODO(T2-012)`.
