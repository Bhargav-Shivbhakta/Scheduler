# Money

One budget, one record for each cost.

Not built yet. Block 7: Semester and classes.

| File | Does |
|---|---|
| `index.ts` | The only door: `facts()`, `decide()`, `save()` |
| `rules.ts` | Yes or no, without the database |
| `budget.ts` | Reads and writes: Budget |
| `cost.ts` | Reads and writes: Cost |
| `payRate.ts` | Reads and writes: Pay rate |

It never uses another engine. Used by 34 actions: people.merge, people.end, events.recount, events.post, events.resize, events.move, events.cancel, events.moveAll, shifts.claim, shifts.addTa, shifts.drop, shifts.remove, shifts.makeRoom, shifts.cover, shifts.answer, shifts.recheck, shifts.extend, shifts.handover, checkin.confirm, checkin.close, checkin.sign, checkin.absent, checkin.correct, hours.apply, work.handover, work.plan, work.log, work.emergency, work.decide, money.budget, money.rate, money.estimate, money.payroll, timers.nightly.
