# Safe reports

Concerns only a chosen person can read.

Not built yet. Block 18: Safe reports.

| File | Does |
|---|---|
| `index.ts` | The only door: `facts()`, `decide()`, `save()` |
| `rules.ts` | Yes or no, without the database |
| `case.ts` | Reads and writes: Case |
| `caseReader.ts` | Reads and writes: Case reader |
| `caseSubject.ts` | Reads and writes: Case subject |

It never uses another engine. Used by 2 actions: cases.report, cases.decide.
