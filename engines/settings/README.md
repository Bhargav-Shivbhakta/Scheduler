# Settings

Every number that can change, with its date.

Not built yet. Block 3: The gate.

| File | Does |
|---|---|
| `index.ts` | The only door: `facts()`, `decide()`, `save()` |
| `rules.ts` | Yes or no, without the database |
| `records.ts` | Its records: Setting version. Reading and writing itself is in `platform/postgres/table.ts` |

It never uses another engine. Used by 6 actions: settings.change, events.acceptLead, shifts.addTa, shifts.recheck, timers.set, feedback.ask.
