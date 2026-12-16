import { describe, expect, it } from 'vitest';
import { applyEventChange } from './change';
import { claimSlot } from './claim';
import { holdSlot } from './hold';
import { releaseSlot } from './release';
import {
  bookingOf,
  codeOf,
  ctxOf,
  EVENT_PATH,
  makeWorld,
  slotPath,
  START,
  UNIT_PATH,
} from './testing.fakes';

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
    expect(await codeOf(holdSlot(ctxOf('w1'), slotPath(1), v.runtime))).not.toBe('OK');
    expect(w.store.commits.length).toBe(commits);
  });
});

describe('checked-in slots and cancellations', () => {
  it('[R-CLM-034] a checked-in slot is not cancelled by an event cancellation', async () => {
    const w = makeWorld(['w1'], 1);
    await claimSlot(ctxOf('w1'), slotPath(1), w.runtime);
    w.store.seed(slotPath(1), { ...w.store.at(slotPath(1)), state: 'checked_in' });
    w.store.seed(EVENT_PATH, {
      ...w.store.at(EVENT_PATH),
      status: 'changing',
      cancelling: true,
      version: 4,
    });
    const out = await applyEventChange(EVENT_PATH, 4, {
      ...w.runtime,
      domainEventId: 'unused',
    }).catch((e: unknown) => e);
    expect(w.store.at(slotPath(1))).toMatchObject({ state: 'checked_in' });
    expect(w.store.paths(`${UNIT_PATH}/drops/`)).toEqual([]);
    expect(out).toBeDefined();
  });
});
