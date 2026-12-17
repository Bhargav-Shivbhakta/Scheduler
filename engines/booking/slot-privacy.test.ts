import { describe, expect, it } from 'vitest';
import { claimSlot } from './claim';
import { holdSlot } from './hold';
import { releaseSlot } from './release';
import { bookingOf, ctxOf, emptyBooking, makeWorld, slotPath, START } from './testing.fakes';

const publicSlot = (w: ReturnType<typeof makeWorld>) => JSON.stringify(w.store.at(slotPath(1)));

describe('public slot documents never name a worker', () => {
  it('[R-SEC-052] a claim, a hold and a drop each leave updatedBy as system and no worker ID', async () => {
    const w = makeWorld(['w1'], 1);
    w.store.seed('orgs/o1/flags/current', { surveysEnabled: true });
    w.store.seed(bookingOf('w1'), emptyBooking({ pendingSurveyCount: 1 }));
    w.clock = START - 48 * 3_600_000;
    await holdSlot(ctxOf('w1'), slotPath(1), w.runtime);
    expect(w.store.at(slotPath(1))).toMatchObject({ updatedBy: 'system' });
    expect(publicSlot(w)).not.toContain('w1');
    w.store.seed(bookingOf('w1'), emptyBooking());
    await claimSlot(ctxOf('w1'), slotPath(1), w.runtime);
    expect(w.store.at(slotPath(1))).toMatchObject({ state: 'assigned', updatedBy: 'system' });
    expect(publicSlot(w)).not.toContain('w1');
    await releaseSlot(ctxOf('w1'), slotPath(1), w.runtime);
    expect(w.store.at(slotPath(1))).toMatchObject({ state: 'open', updatedBy: 'system' });
    expect(publicSlot(w)).not.toContain('w1');
  });

  it('[R-SEC-052] the audit entry still names the acting worker', async () => {
    const w = makeWorld(['w1'], 1);
    await claimSlot(ctxOf('w1'), slotPath(1), w.runtime);
    const entries = w.store.paths('orgs/o1/audit/').map((p) => w.store.at(p));
    expect(entries.some((e) => e?.['actorId'] === 'w1' && e['action'] === 'slot.claimed')).toBe(
      true,
    );
  });
});
