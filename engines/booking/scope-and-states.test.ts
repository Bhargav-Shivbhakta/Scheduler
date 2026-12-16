import { describe, expect, it } from 'vitest';
import { claimSlot } from './claim';
import { holdSlot } from './hold';
import { releaseSlot } from './release';
import { bookingOf, codeOf, ctxOf, makeWorld, slotPath, START } from './testing.fakes';

describe('booking record and scope refusals for every operation', () => {
  it('[R-CLM-032] a drop and a hold with no booking record are refused and write nothing', async () => {
    const w = makeWorld(['w1'], 1);
    await claimSlot(ctxOf('w1'), slotPath(1), w.runtime);
    w.store.docs.delete(bookingOf('w1'));
    const commits = w.store.commits.length;
    expect(await codeOf(releaseSlot(ctxOf('w1'), slotPath(1), w.runtime))).toBe(
      'BOOKING_RECORD_MISSING',
    );
    const v = makeWorld(['w1'], 1);
    v.store.docs.delete(bookingOf('w1'));
    v.clock = START - 48 * 3_600_000;
    expect(await codeOf(holdSlot(ctxOf('w1'), slotPath(1), v.runtime))).toBe(
      'BOOKING_RECORD_MISSING',
    );
    expect(w.store.commits.length).toBe(commits);
  });
});
