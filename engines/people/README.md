# People

One record for each person, their jobs and what they may do.

Not built yet. Block 5: People and sign-in.

| File | Does |
|---|---|
| `index.ts` | The only door: `facts()`, `decide()`, `save()` |
| `rules.ts` | Yes or no, without the database |
| `person.ts` | Reads and writes: Person |
| `login.ts` | Reads and writes: Login |
| `job.ts` | Reads and writes: Job |
| `permission.ts` | Reads and writes: Permission |
| `standIn.ts` | Reads and writes: Stand-in |
| `statement.ts` | Reads and writes: Statement |
| `legalHold.ts` | Reads and writes: Legal hold |
| `star.ts` | Reads and writes: Star |

It never uses another engine. Used by 40 actions: people.add, people.complete, people.star, people.join, people.merge, people.end, people.state, people.keep, people.export, people.purge, people.closeUniversity, people.allow, people.standin, people.support, events.class, events.lead, events.acceptLead, events.host, events.post, shifts.claim, shifts.addTa, shifts.backup, shifts.askOver, shifts.makeRoom, shifts.cover, shifts.invite, shifts.answer, shifts.recheck, shifts.handover, checkin.walkin, checkin.mark, work.handover, work.plan, work.expect, money.rate, requests.outside, uploads.load, uploads.accept, alerts.send, hiring.hire.
