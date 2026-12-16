import { describe, expect, it } from 'vitest';
import { EVENT_PATH, database, outcome, race, seed } from './slots-emulator.fakes';

// Runs against the Firestore emulator (`pnpm test:rules`), never in the plain unit run.
describe('claims racing in Firestore', () => {
  it('[R-PERF-004] 30 workers race for 5 slots: exactly 5 winners, no double assignment, ledgers match, event untouched', async () => {
    const workers = await seed(30, 5);
    const before = (await database().doc(EVENT_PATH).get()).data();
    const result = await race(workers, 5);
    const out = await outcome(workers, 5);
    expect(result.winners).toBe(5);
    expect(out.assignees).toHaveLength(5);
    expect(new Set(out.assignees).size).toBe(5);
    expect(out.bookedSlots).toBe(5);
    expect(out.ledgerMinutes).toBe(5 * 90);
    expect((await database().doc(EVENT_PATH).get()).data()).toEqual(before);
  }, 120_000);
});
