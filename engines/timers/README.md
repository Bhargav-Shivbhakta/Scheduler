# Timers

Opens, closes, reminds, and splits big jobs.

Not built yet. Block 6: Timers and alerts.

| File | Does |
|---|---|
| `index.ts` | The only door: `facts()`, `decide()`, `save()` |
| `rules.ts` | Yes or no, without the database |
| `timer.ts` | Reads and writes: Timer |
| `jobPiece.ts` | Reads and writes: Job piece |

It never uses another engine. Used by 3 actions: timers.set, timers.nightly, timers.watch.
