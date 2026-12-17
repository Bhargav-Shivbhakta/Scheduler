import { describe, expect, it } from 'vitest';
import { EVENT_PATH, database, outcome, race, seed } from './slots-emulator.fakes';

// Runs against the Firestore emulator (`pnpm test:rules`), never in the plain unit run.
describe('claims racing in Firestore', () => {
  it('[R-PERF-004] [R-CLM-016] 12 workers race for 4 slots: losers get SLOT_TAKEN, exactly 4 winners, no double assignment, ledgers match, event untouched', async () => {
    const workers = await seed(12, 4);
    const before = (await database().doc(EVENT_PATH).get()).data();
    const result = await race(workers, 150); // arrivals in sequence; see race() and T-39
    const out = await outcome(workers, 4);
    expect(result.winners).toBe(4);
    console.info(
      `abort reasons ${JSON.stringify(result.byCode)} tx failures ${JSON.stringify(result.txFailures)}`,
    );
    expect(result.loserFinal.every((c) => c === 'SLOT_TAKEN')).toBe(true);
    expect(out.assignees).toHaveLength(4);
    expect(new Set(out.assignees).size).toBe(4);
    expect(out.bookedSlots).toBe(4);
    expect(out.ledgerMinutes).toBe(4 * 90);
    expect((await database().doc(EVENT_PATH).get()).data()).toEqual(before);
  }, 300_000);
});
