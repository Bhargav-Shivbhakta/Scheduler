# The team

| Who | Model | Does |
|---|---|---|
| Bhargav, CEO | | Decides, tries every stage |
| CTO | Opus | Plans, writes task cards, joins the parts |
| Saving and safety | Opus | Database, gate, sign-in, privacy |
| Exams and shifts | Sonnet | Exams, shifts, check-in, uploads |
| Hours and work | Sonnet | Hours, work, pay, requests, messages |
| Screens | Sonnet | Every screen, from the mockup |
| Helper | Haiku | Test data, texts, small jobs |
| Record keeper | Sonnet | Cards, notes, decisions, history, the file map |
| Critical reviewer | Opus | Sign-in, claims, hours, pay, privacy |
| Everyday reviewer | Sonnet | Screens, texts, lists |

- `blocks.json`: where each block stands: `next`, `building`, `review`, `done`. A block can only be `done` when all its rules have proof.
- `tasks/`: one card for each task. `notes/`: one note when it is finished.
- `open-questions.md`: what waits for an answer.

The record keeper, after every session: adds decisions to `docs/decisions`, the talk to `docs/history`, updates `HANDOFF.md`, and passes new names and functions to the builders who use them.
