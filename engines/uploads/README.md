# Uploads

Lists and files, checked before they count.

Not built yet. Block 13: Upload lists.

| File | Does |
|---|---|
| `index.ts` | The only door: `facts()`, `decide()`, `save()` |
| `rules.ts` | Yes or no, without the database |
| `records.ts` | Its records: Upload, Conflict. Reading and writing itself is in `platform/postgres/table.ts` |

It never uses another engine. Used by 3 actions: uploads.load, uploads.accept, uploads.acceptPlan.
