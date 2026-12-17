import { describe, expect, it } from 'vitest';
import { claimSlot } from './claim';
import { MAX_ATTEMPTS, WINDOW_MS } from './rate-limit';
import type { BookingRuntime } from './ports';
import { codeOf, ctxOf, errorOf, makeWorld, slotPath } from './testing.fakes';
import type { World } from './testing.fakes';

const [w1, w2] = [ctxOf('w1'), ctxOf('w2')];
const rateDoc = 'orgs/o1/people/w1/claimRate/current';

async function takenSlotWorld(): Promise<World> {
  const w = makeWorld(['w1', 'w2'], 1);
  await claimSlot(w2, slotPath(1), w.runtime);
  return w;
}

function spied(w: World): { runtime: BookingRuntime; reads: string[] } {
  const reads: string[] = [];
  const runtime: BookingRuntime = {
    ...w.runtime,
    transact: (fn) =>
      w.runtime.transact((scope) =>
        fn({
          ...scope,
          tx: new Proxy(scope.tx, {
            get: (t, k) =>
              k === 'get'
                ? (p: string) => (reads.push(p), t.get(p))
                : (t as never as Record<string | symbol, unknown>)[k],
          }),
        }),
      ),
  };
  return { runtime, reads };
}

describe('claim rate limit', () => {
  it('[R-CLM-035] the 11th attempt in 10 seconds is RATE_LIMITED, whatever the first ten did', async () => {
    const w = await takenSlotWorld();
    for (let i = 0; i < MAX_ATTEMPTS; i += 1)
      expect(await codeOf(claimSlot(w1, slotPath(1), w.runtime))).toBe('SLOT_TAKEN');
    expect(await codeOf(claimSlot(w1, slotPath(1), w.runtime))).toBe('RATE_LIMITED');
    expect(w.store.at<{ attempts: number[] }>(rateDoc)?.attempts).toHaveLength(MAX_ATTEMPTS);
    expect(await codeOf(claimSlot(w2, slotPath(1), w.runtime))).toBe('OK');
  });

  it('[R-CLM-035] the window slides: after 10 seconds the person may try again', async () => {
    const w = await takenSlotWorld();
    for (let i = 0; i < MAX_ATTEMPTS; i += 1) await codeOf(claimSlot(w1, slotPath(1), w.runtime));
    w.clock += WINDOW_MS - 1;
    expect(await codeOf(claimSlot(w1, slotPath(1), w.runtime))).toBe('RATE_LIMITED');
    w.clock += 1;
    expect(await codeOf(claimSlot(w1, slotPath(1), w.runtime))).toBe('SLOT_TAKEN');
  });

  it('[R-CLM-035] a damaged counter is refused rather than reset', async () => {
    for (const bad of [
      { attempts: 'x' },
      { attempts: [1.5] },
      { attempts: Array(11).fill(1) },
      5,
    ]) {
      const w = await takenSlotWorld();
      w.store.seed(rateDoc, bad as object);
      expect(await codeOf(claimSlot(w1, slotPath(1), w.runtime))).toBe('RECORD_INVALID');
    }
  });
});

describe('claim reads the slot first', () => {
  it('[R-CLM-037] a claim for a taken slot reads only the counter, the slot and its assignment', async () => {
    const w = await takenSlotWorld();
    const { runtime, reads } = spied(w);
    expect((await errorOf(claimSlot(w1, slotPath(1), runtime))).code).toBe('SLOT_TAKEN');
    expect(reads).toEqual([rateDoc, slotPath(1), `${slotPath(1)}/private/assignment`]);
  });
});

describe('claim reads the slot first (holds)', () => {
  it('[R-CLM-037] a slot held for someone else fails the same way, before any other read', async () => {
    const w = makeWorld(['w1', 'w2'], 1);
    w.store.seed(`${slotPath(1)}/private/assignment`, {
      assigneeId: null,
      hostIds: ['h1'],
      claimedAt: null,
      holdBy: 'w2',
    });
    w.store.seed(slotPath(1), {
      ...w.store.at(slotPath(1)),
      holdUntil: new Date(w.clock + 60_000).toISOString(),
    });
    const { runtime, reads } = spied(w);
    expect((await errorOf(claimSlot(w1, slotPath(1), runtime))).reason).toBe('HOLD_BY_OTHER');
    expect(reads).toEqual([rateDoc, slotPath(1), `${slotPath(1)}/private/assignment`]);
  });
});
