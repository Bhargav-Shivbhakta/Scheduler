# Hours

One ledger for each person and week.

Not built yet. Block 8: Post an exam.

| File | Does |
|---|---|
| `index.ts` | The only door: `facts()`, `decide()`, `save()` |
| `rules.ts` | Yes or no, without the database |
| `records.ts` | Its records: Planned time, Worked time, Correction, Person week. Reading and writing itself is in `platform/postgres/table.ts` |

It never uses another engine. Used by 38 actions: people.merge, people.end, people.export, people.closeUniversity, events.post, events.move, events.cancel, events.moveAll, shifts.claim, shifts.addTa, shifts.drop, shifts.remove, shifts.backup, shifts.leaveList, shifts.askOver, shifts.makeRoom, shifts.letGo, shifts.cover, shifts.invite, shifts.answer, shifts.recheck, shifts.extend, shifts.handover, checkin.confirm, checkin.close, checkin.sign, checkin.absent, checkin.correct, hours.move, hours.apply, hours.otherJob, work.handover, work.plan, work.log, work.emergency, work.decide, money.estimate, timers.nightly.
