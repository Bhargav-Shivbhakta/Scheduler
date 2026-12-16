import { describe, expect, it } from 'vitest';
import { EVENT_PATH, database, outcome, race, seed } from './slots-emulator.fakes';

// Scaled load shape (emulator only): 60 workers race for one exam's last 10 slots. The BUSY_RETRY
// rate is printed, not asserted: R-PERF-003 (300 workers) stays designed until measured on a real project.
describe('60 workers racing for one exam', () => {
  it.skip('[R-CLM-016] [R-PERF-004] every slot gets exactly one worker and no counter on the event is written', async () => {
    const workers = await seed(60, 10);
    const before = (await database().doc(EVENT_PATH).get()).data();
    const result = await race(workers);
    const out = await outcome(workers, 10);
    console.info(
      `BUSY_RETRY ${result.busy} of ${result.attempts} attempts; by code ${JSON.stringify(result.byCode)}; tx failures ${JSON.stringify(result.txFailures)}`,
    );
    // Losers must be told SLOT_TAKEN (not a busy answer) once nothing is left (R-CLM-016).
    expect(result.loserFinal).toHaveLength(50);
    expect(result.loserFinal.every((c) => c === 'SLOT_TAKEN')).toBe(true);
    expect(result.winners).toBe(10);
    expect(new Set(out.assignees).size).toBe(10);
    expect(out.bookedSlots).toBe(10);
    expect(out.ledgerMinutes).toBe(10 * 90);
    expect((await database().doc(EVENT_PATH).get()).data()).toEqual(before);
  }, 900_000);
});
