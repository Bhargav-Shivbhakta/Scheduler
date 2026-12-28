# Safe reports

Concerns only a chosen person can read.

Not built yet. Block 18: Safe reports.

| File | Does |
|---|---|
| `index.ts` | The only door: `facts()`, `decide()`, `save()` |
| `rules.ts` | Yes or no, without the database |
| `records.ts` | Its records: Case, Case reader, Case subject. Reading and writing itself is in `platform/postgres/table.ts` |

It never uses another engine. Used by 2 actions: cases.report, cases.decide.
