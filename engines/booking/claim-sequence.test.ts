import { describe, expect, it } from 'vitest';
import { claimSlot } from './claim';
import { releaseSlot } from './release';
import { codeOf, ctxOf, ledgerOf, makeWorld, slotPath } from './testing.fakes';

describe('claims in sequence', () => {
  it('[R-CLM-016] the second claim for the last slot gets SLOT_TAKEN and nothing changes for them', async () => {
    const w = makeWorld(['w1', 'w2'], 1);
    await claimSlot(ctxOf('w1'), slotPath(1), w.runtime);
    expect(await codeOf(claimSlot(ctxOf('w2'), slotPath(1), w.runtime))).toBe('SLOT_TAKEN');
    expect(w.store.at(ledgerOf('w2'))).toBeUndefined();
  });

  it('[R-HRS-070] after a claim and a drop the ledger equals the sum of the assignments', async () => {
    const w = makeWorld(['w1'], 2);
    await claimSlot(ctxOf('w1'), slotPath(1), w.runtime);
    await releaseSlot(ctxOf('w1'), slotPath(1), w.runtime);
    await claimSlot(ctxOf('w1'), slotPath(2), w.runtime);
    expect(w.store.at(ledgerOf('w1'))).toMatchObject({ workMinutes: 90 });
  });
});
