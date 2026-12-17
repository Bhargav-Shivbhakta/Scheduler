import { describe, expect, it } from 'vitest';
import { claimSlot } from './claim';
import { holdSlot } from './hold';
import { bookingOf, ctxOf, emptyBooking, makeWorld, slotPath, START } from './testing.fakes';

describe('holdSlot with a racing claim', () => {
  it('[R-SRV-014] a hold survives until it ends and a rival claim cannot take the slot meanwhile', async () => {
    const w = makeWorld(['w1', 'w2'], 1);
    w.store.seed('orgs/o1/flags/current', { surveysEnabled: true });
    w.store.seed(bookingOf('w1'), emptyBooking({ pendingSurveyCount: 1 }));
    w.clock = START - 48 * 3_600_000;
    await holdSlot(ctxOf('w1'), slotPath(1), w.runtime);
    w.clock += 60_000;
    const rival = await claimSlot(ctxOf('w2'), slotPath(1), w.runtime).catch((e: unknown) => e);
    expect(rival).toMatchObject({ reason: 'HOLD_BY_OTHER' });
    w.store.seed(
      bookingOf('w1'),
      emptyBooking({
        pendingSurveyCount: 0,
        activeHold: { slotPath: slotPath(1), until: w.clock + 60_000 },
      }),
    );
    const mine = await claimSlot(ctxOf('w1'), slotPath(1), w.runtime);
    expect(mine.state).toBe('assigned');
    expect(w.store.at(slotPath(1))).toMatchObject({ state: 'assigned', holdUntil: null });
  });
});
