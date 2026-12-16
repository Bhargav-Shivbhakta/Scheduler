import { describe, expect, it } from 'vitest';
import { claimAny } from './claim-any';
import { claimSlot } from './claim';
import { holdSlot } from './hold';
import {
  assignmentOf,
  bookingOf,
  codeOf,
  ctxOf,
  emptyBooking,
  EVENT_PATH,
  makeWorld,
  slotPath,
  START,
} from './testing.fakes';

const [w1, w2] = [ctxOf('w1'), ctxOf('w2')];
const taken = () => ({ assigneeId: 'w2', hostIds: ['h1'], claimedAt: null, holdBy: null });

describe('claimAny when a slot is lost between listing and claiming', () => {
  it('[R-CLM-036] a slot taken in that instant is skipped and the next one is claimed', async () => {
    const w = makeWorld(['w1', 'w2'], 2);
    w.before.set(3, () => {
      w.store.seed(slotPath(1), { ...w.store.at(slotPath(1)), state: 'assigned' });
      w.store.seed(assignmentOf(1), taken());
    });
    const rt = { ...w.runtime, random: () => 0 };
    const r = await claimAny(w1, EVENT_PATH, rt);
    expect(r.slotPath).toBe(slotPath(2));
  });

  it('[R-CLM-036] a slot held for someone else in that instant is skipped too', async () => {
    const w = makeWorld(['w1', 'w2'], 2);
    w.before.set(3, () => {
      w.store.seed(slotPath(1), {
        ...w.store.at(slotPath(1)),
        holdUntil: new Date(w.clock + 60_000).toISOString(),
      });
      w.store.seed(assignmentOf(1), { ...taken(), assigneeId: null, holdBy: 'w2' });
    });
    const r = await claimAny(w1, EVENT_PATH, { ...w.runtime, random: () => 0 });
    expect(r.slotPath).toBe(slotPath(2));
  });

  it('[R-CLM-036] a contended slot that is gone by the second look ends in SLOT_TAKEN', async () => {
    const w = makeWorld(['w1', 'w2'], 1);
    w.contendAttempts.add(3);
    w.before.set(5, () => {
      w.store.seed(slotPath(1), { ...w.store.at(slotPath(1)), state: 'assigned' });
      w.store.seed(assignmentOf(1), taken());
    });
    expect(await codeOf(claimAny(w1, EVENT_PATH, w.runtime))).toBe('SLOT_TAKEN');
  });
});

describe('single-slot claim for an own hold only', () => {
  it('[R-CLM-036] succeeds for the slot the worker holds and refuses any other', async () => {
    const w = makeWorld(['w1', 'w2'], 2);
    w.store.seed('orgs/o1/flags/current', { surveysEnabled: true });
    w.store.seed(bookingOf('w1'), emptyBooking({ pendingSurveyCount: 1 }));
    w.clock = START - 48 * 3_600_000;
    await holdSlot(w1, slotPath(1), w.runtime);
    w.store.seed(bookingOf('w1'), emptyBooking());
    const own = { ownHoldOnly: true };
    expect(await codeOf(claimSlot(w1, slotPath(2), w.runtime, own))).toBe('NOT_ELIGIBLE');
    expect(await codeOf(claimSlot(w1, slotPath(1), w.runtime, own))).toBe('OK');
    expect(await codeOf(claimSlot(w2, slotPath(2), w.runtime, own))).toBe('NOT_ELIGIBLE');
    expect(await codeOf(claimSlot(w1, slotPath(1), w.runtime, own))).toBe('OK');
  });
});
