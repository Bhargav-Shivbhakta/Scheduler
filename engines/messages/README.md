# Messages

Conversations and announcements.

Not built yet. Block 17: Messages and inbox.

| File | Does |
|---|---|
| `index.ts` | The only door: `facts()`, `decide()`, `save()` |
| `rules.ts` | Yes or no, without the database |
| `conversation.ts` | Reads and writes: Conversation |
| `message.ts` | Reads and writes: Message |
| `messageVersion.ts` | Reads and writes: Message version |

It never uses another engine. Used by 4 actions: people.purge, people.closeUniversity, messages.send, messages.edit.
