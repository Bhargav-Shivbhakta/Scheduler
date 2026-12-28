# Messages

Conversations and announcements.

Not built yet. Block 17: Messages and inbox.

| File | Does |
|---|---|
| `index.ts` | The only door: `facts()`, `decide()`, `save()` |
| `rules.ts` | Yes or no, without the database |
| `records.ts` | Its records: Conversation, Message, Message version. Reading and writing itself is in `platform/postgres/table.ts` |

It never uses another engine. Used by 4 actions: people.purge, people.closeUniversity, messages.send, messages.edit.
