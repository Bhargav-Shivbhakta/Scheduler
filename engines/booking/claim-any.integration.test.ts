import { describe, expect, it } from 'vitest';
import { claimAny } from './claim-any';
import { assignmentOf, ctxOf, EVENT_PATH, makeWorld, slotPath } from './testing.fakes';

describe('claimAny racing', () => {
  it('[R-CLM-036] a worker who loses a slot to a rival in the same instant gets another slot at once', async () => {
    const w = makeWorld(['w1', 'w2'], 2);
    const rt1 = { ...w.runtime, random: () => 0 };
    w.interfereSkip = 1;
    w.interfere = async () =>
      void (await claimAny(ctxOf('w2'), EVENT_PATH, { ...w.runtime, random: () => 0 }));
    const mine = await claimAny(ctxOf('w1'), EVENT_PATH, rt1);
    const owners = [1, 2].map(
      (n) => w.store.at<{ assigneeId: string }>(assignmentOf(n))?.assigneeId,
    );
    expect(owners.sort()).toEqual(['w1', 'w2']);
    expect([slotPath(1), slotPath(2)]).toContain(mine.slotPath);
    expect(w.sleeps).toEqual([0, 0]); // one start spread per claimant, never between slots
  });
});
