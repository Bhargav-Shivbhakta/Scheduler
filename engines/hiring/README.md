# Hiring

Job posts and applications.

Not built yet. Block 21: Add-ons.

| File | Does |
|---|---|
| `index.ts` | The only door: `facts()`, `decide()`, `save()` |
| `rules.ts` | Yes or no, without the database |
| `records.ts` | Its records: Job post, Application. Reading and writing itself is in `platform/postgres/table.ts` |

It never uses another engine. Used by 3 actions: hiring.post, hiring.apply, hiring.hire.
