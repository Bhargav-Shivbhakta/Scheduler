import { describe, expect, it } from 'vitest';
import { claimSlot } from './claim';
import { holdSlot } from './hold';
import { codeOf, ctxOf, errorOf, makeWorld, slotPath, UNIT_PATH } from './testing.fakes';

const off = `${UNIT_PATH}/offerings/off1`;
const asHost = (w: ReturnType<typeof makeWorld>, pid: string) => {
  const doc = w.store.at<Record<string, unknown>>(off);
  w.store.seed(off, { ...doc, hostIds: ['h1', pid] });
};

describe('hosts cannot take or hold worker slots', () => {
  it("[R-STF-007] the offering's current hosts decide, even when the event copy is out of date", async () => {
    const w = makeWorld(['w1'], 1);
    asHost(w, 'w1');
    const e = await errorOf(claimSlot(ctxOf('w1'), slotPath(1), w.runtime));
    expect(e).toMatchObject({ code: 'NOT_ELIGIBLE', reason: 'IS_HOST' });
  });

  it('[R-STF-007] a host who was removed from the offering may claim again', async () => {
    const w = makeWorld(['w1'], 1);
    w.store.seed(slotPath(1).replace('/slots/s1', ''), {
      ...w.store.at<Record<string, unknown>>(slotPath(1).replace('/slots/s1', '')),
      hostIds: ['w1'],
    });
    expect(await codeOf(claimSlot(ctxOf('w1'), slotPath(1), w.runtime))).toBe('OK');
  });

  it('[R-STF-007] a host cannot hold a slot either', async () => {
    const w = makeWorld(['w1'], 1);
    asHost(w, 'w1');
    const e = await errorOf(holdSlot(ctxOf('w1'), slotPath(1), w.runtime));
    expect(e).toMatchObject({ code: 'NOT_ELIGIBLE', reason: 'IS_HOST' });
  });
});
