# Hand-over: read this first

Last updated: 29 December 2026

## Where we stand
The app is being built new. Branch `quarters`. The branch `main` still holds the old code and stays as it is until the CEO approves the switch.

| | |
|---|---|
| Design | The mockup in `docs/mockup`. The CEO calls it final. On 28 December Courses changed for professor and coordinator (N-88 to N-95), and on 29 December the whole student side (N-109 to N-157), not approved yet. The architecture does not include N-97 to N-157 yet. Five small screens are still missing (`docs/design`) |
| Architecture | 19 engines, 103 actions, 25 blocks, 480 code files planned (`docs/architecture`, `docs/files.md`). Tested on Postgres 16 with 194 tests, not approved as a whole yet |
| App code | None yet |
| Rules | All 663 old rules compared and kept, 8 new (`docs/rules`) |
| Checks | Types, file size, folder borders, secrets, school words, design, file map, tests, rules: `pnpm check` |

## Next
1. Block 1, Clean start: this branch. Finished when the CEO has looked at it.
2. Blocks 2 to 6: database, gate, look and frame, people and sign-in, timers and alerts. **Waiting for the CEO's go.**
3. The CEO creates a Google Cloud trial project by the end of stage 1.

## Waiting for others
SDSU: hours of TAs above their contract, payroll rounding, sign-in, a data agreement before any real person uses the app.

## Careful
- The repository is public.
- The deploy jobs of the old code are switched off on this branch only. On `main`, a push to the old app folders still starts them, and one runs every Monday.
- Merging this branch removes those jobs.
- `old/` is for looking things up. A check stops imports.

## Open questions
`docs/team/open-questions.md`. Until a question about an old rule is answered, the old rule counts.
