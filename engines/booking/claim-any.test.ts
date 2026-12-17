import { describe, expect, it } from 'vitest';
import { claimAny } from './claim-any';
import { claimSlot } from './claim';
import { MAX_ATTEMPTS } from './rate-limit';
import {
  assignmentOf,
  bookingOf,
  emptyBooking,
  START,
  codeOf,
  ctxOf,
  errorOf,
  EVENT_PATH,
  makeWorld,
  slotPath,
} from './testing.fakes';

const [w1, w2] = [ctxOf('w1'), ctxOf('w2')];

describe('claimAny', () => {
  it('[R-CLM-036] gives the worker one of the open slots and never one that is taken', async () => {
    const w = makeWorld(['w1', 'w2'], 3);
    await claimSlot(w2, slotPath(1), w.runtime);
    const r = await claimAny(w1, EVENT_PATH, w.runtime);
    expect([slotPath(2), slotPath(3)]).toContain(r.slotPath);
    expect(w.store.at(assignmentOf(Number(r.slotPath.slice(-1))))).toMatchObject({
      assigneeId: 'w1',
    });
  });

  it('[R-CLM-036] the order is random per request (the random source decides)', async () => {
    const picks = new Set<string>();
    for (const roll of [0, 0.99]) {
      const w = makeWorld(['w1'], 3);
      const rt = { ...w.runtime, random: () => roll };
      picks.add((await claimAny(w1, EVENT_PATH, rt)).slotPath);
    }
    expect(picks.size).toBe(2);
  });
});

describe('claimAny and holds', () => {
  it('[R-CLM-036] a slot the worker holds is tried first', async () => {
    const w = makeWorld(['w1'], 3);
    w.store.seed(slotPath(3), {
      ...w.store.at(slotPath(3)),
      holdUntil: new Date(w.clock + 60_000).toISOString(),
    });
    w.store.seed(`${slotPath(3)}/private/assignment`, {
      assigneeId: null,
      hostIds: ['h1'],
      claimedAt: null,
      holdBy: 'w1',
    });
    expect((await claimAny(w1, EVENT_PATH, w.runtime)).slotPath).toBe(slotPath(3));
  });

  it('[R-CLM-036] a slot held for someone else is not offered; with none left it is SLOT_TAKEN', async () => {
    const w = makeWorld(['w1', 'w2'], 2);
    await claimSlot(w2, slotPath(1), w.runtime);
    w.store.seed(slotPath(2), {
      ...w.store.at(slotPath(2)),
      holdUntil: new Date(w.clock + 60_000).toISOString(),
    });
    w.store.seed(`${slotPath(2)}/private/assignment`, {
      assigneeId: null,
      hostIds: ['h1'],
      claimedAt: null,
      holdBy: 'w2',
    });
    expect(await codeOf(claimAny(w1, EVENT_PATH, w.runtime))).toBe('SLOT_TAKEN');
  });
});

describe('claimAny and contention', () => {
  it('[R-CLM-036] moves on at once when a slot is contended, with no waiting', async () => {
    const w = makeWorld(['w1'], 2);
    w.contendAttempts.add(2);
    const r = await claimAny(w1, EVENT_PATH, w.runtime);
    expect(r.state).toBe('assigned');
    expect(w.sleeps).toEqual([]); // no waiting before a claim or between slots (T-39)
  });

  it('[R-CLM-036] contention on every slot ends in BUSY_RETRY, not SLOT_TAKEN', async () => {
    const w = makeWorld(['w1'], 2);
    for (const n of [2, 3, 4, 5]) w.contendAttempts.add(n);
    expect(await codeOf(claimAny(w1, EVENT_PATH, w.runtime))).toBe('BUSY_RETRY');
    expect(w.sleeps).toEqual([]); // no waiting before a claim or between slots (T-39)
  });

  it('[R-CLM-036] refuses a worker outside the unit, a bad path, a bad random source and a flood', async () => {
    const w = makeWorld(['w1'], 2);
    expect(await codeOf(claimAny(ctxOf('w1', 'worker', 'o2'), EVENT_PATH, w.runtime))).toBe(
      'NOT_AUTHORIZED',
    );
    await expect(claimAny(w1, 'orgs/o1/units/u1', w.runtime)).rejects.toThrow(/event path/);
    const bad = { ...w.runtime, random: () => 1 };
    expect(await codeOf(claimAny(w1, EVENT_PATH, bad))).toBe('INVALID_INPUT');
    const x = makeWorld(['w1'], 1);
    await claimSlot(w1, slotPath(1), x.runtime);
    for (let i = 1; i < MAX_ATTEMPTS; i += 1) await codeOf(claimAny(w1, EVENT_PATH, x.runtime));
    expect((await errorOf(claimAny(w1, EVENT_PATH, x.runtime))).code).toBe('RATE_LIMITED');
  });
});

describe('claimAny and refusals about the worker', () => {
  it('[R-CLM-036] a refusal that is about the worker, not the slot, stops the search at once', async () => {
    const w = makeWorld(['w1'], 2);
    const busy = [{ kind: 'once', startsAt: START - 600_000, endsAt: START + 600_000 }];
    w.store.seed(bookingOf('w1'), emptyBooking({ busyIntervals: busy }));
    const e = await errorOf(claimAny(w1, EVENT_PATH, w.runtime));
    expect(e).toMatchObject({ code: 'NOT_ELIGIBLE', reason: 'TIME_CONFLICT' });
  });
});

describe('claimAny (R-CLM-038)', () => {
  it('[R-CLM-038] answers SLOT_TAKEN for a full event and hands a holder their own slot back', async () => {
    const w = makeWorld(['w1', 'w2'], 1);
    await claimSlot(w2, slotPath(1), w.runtime);
    expect(await codeOf(claimAny(w1, EVENT_PATH, w.runtime))).toBe('SLOT_TAKEN');
    const again = await claimAny(w2, EVENT_PATH, w.runtime);
    expect(again.slotPath).toBe(slotPath(1));
    expect(w.store.at(assignmentOf(1))).toMatchObject({ assigneeId: 'w2' });
  });
});

describe('claimAny candidates', () => {
  it('[R-CLM-038] skips closed slots and returns the worker own checked-in slot', async () => {
    const w = makeWorld(['w1', 'w2'], 3);
    w.store.seed(slotPath(1), { ...w.store.at(slotPath(1)), state: 'closed' });
    const r = await claimAny(w1, EVENT_PATH, { ...w.runtime, random: () => 0 });
    expect(r.slotPath).not.toBe(slotPath(1));
    w.store.seed(slotPath(3), { ...w.store.at(slotPath(3)), state: 'checked_in' });
    w.store.seed(assignmentOf(3), {
      assigneeId: 'w2',
      hostIds: ['h1'],
      claimedAt: null,
      holdBy: null,
    });
    w.store.seed(assignmentOf(r.slotPath === slotPath(2) ? 2 : 3), {
      assigneeId: 'w1',
      hostIds: ['h1'],
      claimedAt: null,
      holdBy: null,
    });
    expect(await codeOf(claimAny(w2, EVENT_PATH, w.runtime))).toBe('OK');
  });
});
