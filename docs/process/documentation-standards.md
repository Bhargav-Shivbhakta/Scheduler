# Documentation standards

Goal: if every chat is lost, a new person or AI can continue from the repo alone.

## What must be written down, and where

| Event | Write it in | When |
| --- | --- | --- |
| Product rule added or changed | `docs/product/plan-and-spec.md` + a row in `docs/decisions/README.md` | Same session |
| Technical decision | Row in `docs/decisions/README.md` (options considered, why) | Same session |
| Design change | `docs/architecture/system-design-pack.md` (+ `diagrams.md` if a picture changes) | Same session |
| Verification round | New file in `docs/verification/` (date, subject, verifier, model, findings, fixes, verdict) | Same session |
| Status change of a phase or task | `HANDOFF.md` section 4 | Same session |
| New blocker or open question | `HANDOFF.md` section 5 | Same session |
| Anything at all that changed | One line in `docs/CHANGELOG.md` | End of session |
| Code | Engine `README.md` (purpose, public interface, events, invariants) next to `index.ts`; comments only where the why isn't obvious | With the code |

## Rules

- Write for a reader who never saw the chat: state facts as they stand, with dates.
- One fact in one place; elsewhere link to it.
- Never paste real personal data (student or faculty names, IDs, rosters, exports).
- Record who decided (CEO, CTO, verifier) and the date.
- Never rewrite history in the decision log: supersede with a new row.
- Live docs on claude.ai and the repo copies are kept in step; the CHANGELOG notes each sync.
