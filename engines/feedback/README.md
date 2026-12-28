# Feedback

Surveys. Off until a university agrees.

Not built yet. Block 21: Add-ons.

| File | Does |
|---|---|
| `index.ts` | The only door: `facts()`, `decide()`, `save()` |
| `rules.ts` | Yes or no, without the database |
| `records.ts` | Its records: Survey, Score. Reading and writing itself is in `platform/postgres/table.ts` |

It never uses another engine. Used by 2 actions: feedback.ask, feedback.answer.
