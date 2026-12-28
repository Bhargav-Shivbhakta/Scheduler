# Calendar

Free time, holidays and pay dates.

Not built yet. Block 7: Semester and classes.

| File | Does |
|---|---|
| `index.ts` | The only door: `facts()`, `decide()`, `save()` |
| `rules.ts` | Yes or no, without the database |
| `busyTime.ts` | Reads and writes: Busy time |
| `holiday.ts` | Reads and writes: Holiday |
| `payPeriod.ts` | Reads and writes: Pay period |

It never uses another engine. Used by 24 actions: people.complete, calendar.dates, calendar.free, events.lead, events.acceptLead, events.post, events.move, events.closeDay, events.moveAll, shifts.claim, shifts.addTa, shifts.backup, shifts.askOver, shifts.makeRoom, shifts.cover, shifts.invite, shifts.answer, shifts.recheck, shifts.extend, shifts.handover, work.handover, work.expect, uploads.load, uploads.accept.
