# Alerts

Phone, email and calendar, after saving.

Not built yet. Block 6: Timers and alerts.

| File | Does |
|---|---|
| `index.ts` | The only door: `facts()`, `decide()`, `save()` |
| `rules.ts` | Yes or no, without the database |
| `delivery.ts` | Reads and writes: Delivery |
| `alertChoice.ts` | Reads and writes: Alert choice |
| `calendarLink.ts` | Reads and writes: Calendar link |

It never uses another engine. Used by 7 actions: people.end, people.export, alerts.send, alerts.seen, alerts.feed, alerts.choose, timers.nightly.
