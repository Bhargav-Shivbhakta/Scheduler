# The rules

`rules.yaml` holds every rule we ever had, with its number. Nothing is deleted or reworded.

- `rule`: the original words.
- `check`: what we found when we compared it with today's design on 28 December: `same`, `reword`, `changed`, `gone` or `ask`.
- `today`: the words that count now, if they are not the same. For `gone` it says why. For `ask` it holds the question, and until it is answered the original words count.
- `blocks`: the block or blocks of the plan that must prove it.
- `status`: `designed` until a test proves it in the new app, then `implemented`. `retired` rules stay for the record.
- `before`: what the status was in the old code. It does not count any more.

A number is never used twice. A new rule gets a new number at the end of its group.

`pnpm check` stops when an `implemented` rule has no passing test, or when a finished block still has a rule without proof.

## Where we stand, 28 December 2026

663 old rules, all kept word for word: 23 were already retired. Of the other 640, 220 are the same, 218 say the same in new words, 117 changed, 29 are no longer needed, 56 hold a question. 8 rules are new. The comparison was made by three reviewers from the written decisions, the design and the mockup's code. The builder and the reviewer of a block read each of its rules again.
