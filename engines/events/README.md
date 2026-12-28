# Events

What happens, when, where and who leads it.

Not built yet. Block 7: Semester and classes.

| File | Does |
|---|---|
| `index.ts` | The only door: `facts()`, `decide()`, `save()` |
| `rules.ts` | Yes or no, without the database |
| `group.ts` | Reads and writes: Group |
| `groupPlan.ts` | Reads and writes: Group plan |
| `event.ts` | Reads and writes: Event |
| `placePlan.ts` | Reads and writes: Place plan |
| `roomCount.ts` | Reads and writes: Room count |
| `roomLead.ts` | Reads and writes: Room lead |
| `staffingProposal.ts` | Reads and writes: Staffing proposal |
| `host.ts` | Reads and writes: Host |

It never uses another engine. Used by 39 actions: people.merge, people.end, events.plan, events.class, events.declare, events.staff, events.copy, events.lead, events.acceptLead, events.noLead, events.freeze, events.recount, events.host, events.post, events.resize, events.move, events.cancel, events.moveAll, shifts.claim, shifts.addTa, shifts.drop, shifts.remove, shifts.backup, shifts.askOver, shifts.makeRoom, shifts.cover, shifts.answer, shifts.recheck, shifts.extend, shifts.handover, checkin.longer, hours.apply, work.handover, work.plan, work.emergency, messages.send, uploads.load, uploads.accept, uploads.acceptPlan.
