# Work

Tasks given out, logged and approved.

Not built yet. Block 12: Grading and work.

| File | Does |
|---|---|
| `index.ts` | The only door: `facts()`, `decide()`, `save()` |
| `rules.ts` | Yes or no, without the database |
| `records.ts` | Its records: Task, Daily entry, Week report, Decision, Access grant. Reading and writing itself is in `platform/postgres/table.ts` |

It never uses another engine. Used by 17 actions: people.merge, people.export, people.closeUniversity, events.copy, shifts.makeRoom, hours.apply, work.handover, work.plan, work.log, work.expect, work.access, work.submit, work.grant, work.emergency, work.decide, work.finish, uploads.acceptPlan.
