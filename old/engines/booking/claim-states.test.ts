import { describe, expect, it } from 'vitest';
import { claimSlot } from './claim';
import { codeOf, ctxOf, makeWorld, ORG, slotDoc, slotPath } from './testing.fakes';

describe('claimSlot: slot states and the hour ceiling', () => {
  it('[R-CLM-019] a checked-in slot is taken like an assigned one', async () => {
    const w = makeWorld(['w1', 'w2'], 1);
    w.store.seed(slotPath(1), slotDoc({ state: 'checked_in' }));
    expect(await codeOf(claimSlot(ctxOf('w2'), slotPath(1), w.runtime))).not.toBe('OK');
  });

  it('[R-CLM-020] passes the organization hour ceiling to Rules and refuses a bad one', async () => {
    const w = makeWorld(['w1'], 1);
    w.store.seed(`orgs/${ORG}`, { slug: 'a', status: 'active', hourCeilingMinutes: 2400 });
    expect(await codeOf(claimSlot(ctxOf('w1'), slotPath(1), w.runtime))).toBe('OK');
    const v = makeWorld(['w1'], 1);
    v.store.seed(`orgs/${ORG}`, { slug: 'a', status: 'active', hourCeilingMinutes: 'x' });
    expect(await codeOf(claimSlot(ctxOf('w1'), slotPath(1), v.runtime))).not.toBe('OK');
  });
});
