# Requests

Questions and approvals, with a deadline.

Not built yet. Block 12: Grading and work.

| File | Does |
|---|---|
| `index.ts` | The only door: `facts()`, `decide()`, `save()` |
| `rules.ts` | Yes or no, without the database |
| `request.ts` | Reads and writes: Request |
| `approval.ts` | Reads and writes: Approval |
| `caseLink.ts` | Reads and writes: Case link |

It never uses another engine. Used by 13 actions: people.merge, people.end, events.staff, events.noLead, shifts.askOver, checkin.walkin, checkin.dispute, hours.move, work.access, requests.ask, requests.decide, requests.expire, requests.outside.
