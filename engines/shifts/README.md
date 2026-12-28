# Shifts

Who works when, and the backups.

Not built yet. Block 8: Post an exam.

| File | Does |
|---|---|
| `index.ts` | The only door: `facts()`, `decide()`, `save()` |
| `rules.ts` | Yes or no, without the database |
| `shift.ts` | Reads and writes: Shift |
| `backupPlace.ts` | Reads and writes: Backup place |
| `interest.ts` | Reads and writes: Interest |
| `invite.ts` | Reads and writes: Invite |
| `claimHold.ts` | Reads and writes: Claim hold |

It never uses another engine. Used by 37 actions: people.merge, people.end, people.export, events.recount, events.post, events.resize, events.move, events.cancel, events.moveAll, shifts.open, shifts.claim, shifts.addTa, shifts.drop, shifts.remove, shifts.backup, shifts.leaveList, shifts.askOver, shifts.makeRoom, shifts.letGo, shifts.interest, shifts.cover, shifts.invite, shifts.answer, shifts.recheck, shifts.extend, shifts.handover, checkin.walkin, checkin.confirm, checkin.scan, checkin.mark, checkin.close, checkin.absent, requests.expire, messages.send, timers.nightly, feedback.ask, feedback.answer.
