# Shifts

Who works when, and the backups.

Not built yet. Block 8: Post an exam.

| File | Does |
|---|---|
| `index.ts` | The only door: `facts()`, `decide()`, `save()` |
| `rules.ts` | Yes or no, without the database |
| `records.ts` | Its records: Shift, Backup place, Interest, Invite, Claim hold. Reading and writing itself is in `platform/postgres/table.ts` |

It never uses another engine. Used by 37 actions: people.merge, people.end, people.export, events.recount, events.post, events.resize, events.move, events.cancel, events.moveAll, shifts.open, shifts.claim, shifts.addTa, shifts.drop, shifts.remove, shifts.backup, shifts.leaveList, shifts.askOver, shifts.makeRoom, shifts.letGo, shifts.interest, shifts.cover, shifts.invite, shifts.answer, shifts.recheck, shifts.extend, shifts.handover, checkin.walkin, checkin.confirm, checkin.scan, checkin.mark, checkin.close, checkin.absent, requests.expire, messages.send, timers.nightly, feedback.ask, feedback.answer.
