import { describe, expect, it } from 'vitest';
import { EVENT_PATH, database, outcome, race, seed } from './slots-emulator.fakes';

// Scaled load shape (emulator only): 60 workers race for one exam's last 10 slots. The emulator locks
// pessimistically with long timeouts, so loser answers and the BUSY_RETRY rate are printed, not asserted
// here (T-38): losers' SLOT_TAKEN is proven by the 12-worker race, and R-PERF-003 (300 workers) is
// measured on a real Firebase project before go-live.
describe('60 workers racing for one exam', () => {
  it('[R-PERF-004] every slot gets exactly one worker, ledgers match and no counter on the event is written', async () => {
    const workers = await seed(60, 10);
    const before = (await database().doc(EVENT_PATH).get()).data();
    const result = await race(workers);
    const out = await outcome(workers, 10);
    console.info(
      `BUSY_RETRY ${result.busy} of ${result.attempts} attempts; by code ${JSON.stringify(result.byCode)}; tx failures ${JSON.stringify(result.txFailures)}`,
    );
    expect(result.loserFinal).toHaveLength(50);
    expect(result.winners).toBe(10);
    expect(new Set(out.assignees).size).toBe(10);
    expect(out.bookedSlots).toBe(10);
    expect(out.ledgerMinutes).toBe(10 * 90);
    expect((await database().doc(EVENT_PATH).get()).data()).toEqual(before);
  }, 900_000);
});
