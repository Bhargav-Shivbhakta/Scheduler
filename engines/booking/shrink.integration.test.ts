import { describe, expect, it } from 'vitest';
import { claimSlot } from './claim';
import { createSlotPort } from './slot-port';
import {
  assignmentOf,
  codeOf,
  ctxOf,
  EVENT_PATH,
  iso,
  makeWorld,
  slotPath,
  START,
  END,
} from './testing.fakes';

const view = {
  unitId: 'u1',
  eventId: 'e1',
  offeringId: 'off1',
  startsAt: iso(START),
  endsAt: iso(END),
  locationIds: ['r1'],
  creditMinutes: 90,
  previousCount: 3,
};

describe('changing the slot count after claims', () => {
  it('[R-STF-017] never removes a claimed slot, and the claim survives the refused change', async () => {
    const taken = makeWorld(['w1'], 3);
    await claimSlot(ctxOf('w1'), slotPath(3), taken.runtime);
    const again = createSlotPort(() => new Date(taken.clock));
    expect(
      await codeOf(
        taken.runtime.transact((s) => again.createSlots(s.tx, EVENT_PATH, 1, view, 'closed')),
      ),
    ).toBe('SLOT_STATE');
    expect(taken.store.at(assignmentOf(3))).toMatchObject({ assigneeId: 'w1' });
    expect(taken.store.at(slotPath(1))).toBeDefined();
  });
});
