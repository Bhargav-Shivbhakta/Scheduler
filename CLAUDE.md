# Rules for everyone who works in this repository

Read `HANDOFF.md` first. This file replaces `old/CLAUDE.md` (28 December 2026).

## What counts
1. `docs/decisions/README.md`: every decision. The newest row wins. Rows are added, never rewritten.
2. `docs/rules/rules.yaml`: every rule. Read `today` before `rule`: it holds the wording that counts now.
3. `docs/mockup`: how it looks and what it says. Horizon colors, light only.
4. `docs/architecture`: how it is built. `docs/files.md` lists every code file.

If two of these disagree, stop and ask. Don't quietly fix one of them.

## Building
- Follow the blocks in `docs/architecture/plan.js`. A block starts only when the ones it needs are done.
- Task: card, build, review, CEO looks. The card is in `docs/team/tasks`, written from the template there.
- Whoever builds never reviews the same work. Opus builds and reviews saving, sign-in, claims, hours, pay and privacy. Sonnet builds and reviews the rest. Haiku does small jobs. A task that failed twice goes to Opus.
- Every finished task leaves a hand-over note in `docs/team/notes`. No note, not finished.
- Nothing from `old/` is used. To look something up is fine. A check stops imports.

## Code
- TypeScript, strict. Files up to 400 lines, functions up to 40.
- One button, one file in `apps/functions/actions`. Small helpers stay with their topic.
- An engine never knows another engine. Only actions call engines. `index.ts` is an engine's only door.
- School words only in `packs/proctoring` and the screens.
- The browser never writes to the database. Every change goes through the gate, in one save, with its history.
- Whole minutes. World time in the database, the university's time on the screen.
- A new code file must be on the map (`docs/architecture/files.js`), otherwise `pnpm check` stops.

## No double code
- **Screens:** only parts from `apps/web/src/parts` and frames from `apps/web/src/frames`. A panel never has its own button, color or style. If something is missing, it is added to the library first.
- **Panels:** one panel, many pages. `docs/architecture/panels.js` says which pages share it. "Create an exam" exists once, for professor and coordinator.
- **Pages:** a role is only a list of tabs and panels.
- **Time, money, input checks, texts:** `shared/`. Phone and server use the same file.
- **Database:** `platform/postgres/table.ts` reads and writes. Engines only say what their records look like.
- **Saving:** the gate does login, permission, double tap, locks and history. An action never does this itself.
- Ten equal lines in two places stop `pnpm check`. Before writing something new, search `docs/files.md`.

## Exactly like the mockup
- The library takes its sizes, colors and texts from `docs/mockup`, not from memory.
- Every panel is compared with the mockup picture by picture, on phone, tablet, laptop and one folding phone. A difference is fixed, or shown to the CEO.

## Tests
- Every rule has a test with its number in the name: `it('[R-CLM-001] ...')`. Mark the code with `// @rule R-CLM-001`.
- For critical rules, switch the protection off once and show that the test notices.
- `docs/lessons.md` holds hard cases for each block. They become tests.
- No fake screens, no dead buttons, no skipped tests.

## Privacy, not negotiable
- Never store student names, IDs or grades of people taking an exam. Only head counts.
- Hours, ratings and scores of student workers are education records: least access, every look written down.
- Never store visa or immigration status.
- Staff numbers are used only to match, never shown, never committed.
- Never commit real lists or real email addresses. Invented people use demo.edu.
- Never commit keys or passwords.
- The repository is public. Write nothing here that is private.

## Writing
Plain, short sentences. In the app: positive, never blaming. Missing check-in is "No check-in recorded".
