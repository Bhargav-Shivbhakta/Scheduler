# Check-in

Codes, arrivals, departures and walk-ins.

Not built yet. Block 10: Check-in and hours.

| File | Does |
|---|---|
| `index.ts` | The only door: `facts()`, `decide()`, `save()` |
| `rules.ts` | Yes or no, without the database |
| `records.ts` | Its records: Scan, Attendance, Check-in window. Reading and writing itself is in `platform/postgres/table.ts` |

It never uses another engine. Used by 15 actions: people.purge, people.closeUniversity, shifts.handover, checkin.walkin, checkin.longer, checkin.confirm, checkin.undo, checkin.scan, checkin.mark, checkin.close, checkin.sign, checkin.absent, checkin.correct, checkin.dispute, timers.nightly.
