# Plan and price

What a university pays for Quarters.

Not built yet. Block 20: Quarters owner.

| File | Does |
|---|---|
| `index.ts` | The only door: `facts()`, `decide()`, `save()` |
| `rules.ts` | Yes or no, without the database |
| `records.ts` | Its records: Plan. Reading and writing itself is in `platform/postgres/table.ts` |

It never uses another engine. Used by 1 action: plan.change.
