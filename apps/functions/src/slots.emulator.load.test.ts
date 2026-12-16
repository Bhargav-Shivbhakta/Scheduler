import { describe, expect, it } from 'vitest';
import { EVENT_PATH, database, outcome, race, seed } from './slots-emulator.fakes';

// Full load shape: 300 workers for one exam's last 40 slots (emulator only). The BUSY_RETRY rate
// is printed, not asserted: R-PERF-003 stays designed until it is measured on a real project.
describe('300 workers racing for one exam', () => {
  it('[R-CLM-016] [R-PERF-004] every slot gets exactly one worker and no counter on the event is written', async () => {
    const workers = await seed(300, 40);
    const before = (await database().doc(EVENT_PATH).get()).data();
    const result = await race(workers, 40);
    const out = await outcome(workers, 40);
    console.info(`BUSY_RETRY ${result.busy} of ${result.attempts} attempts`);
    expect(result.winners).toBe(40);
    expect(new Set(out.assignees).size).toBe(40);
    expect(out.bookedSlots).toBe(40);
    expect(out.ledgerMinutes).toBe(40 * 90);
    expect((await database().doc(EVENT_PATH).get()).data()).toEqual(before);
  }, 600_000);
});
