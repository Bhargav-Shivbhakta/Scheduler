import { describe, expect, it } from 'vitest';
import { claimSlot } from './claim';
import { releaseSlot } from './release';
import {
  assignmentOf,
  bookingOf,
  codeOf,
  ctxOf,
  DAY,
  emptyBooking,
  errorOf,
  iso,
  ledgerOf,
  makeWorld,
  NOW,
  seedEvent,
  slotPath,
  START,
  trailDocs,
  UNIT_PATH,
} from './testing.fakes';
import type { World } from './testing.fakes';

const [w1, w2] = [ctxOf('w1'), ctxOf('w2')];
const ledger = (w: World, pid: string, week = '2027-W10') =>
  w.store.at<{ workMinutes: number; entries: { slotPath: string; minutes: number }[] }>(
    ledgerOf(pid, week),
  );
const booked = (w: World, pid: string) =>
  w.store.at<{ assignments: { slotPath: string; minutes: number }[] }>(bookingOf(pid))
    ?.assignments ?? [];

describe('claim races and retries (1/2)', () => {
  it('[R-CLM-016] when two workers race for the last slot exactly one wins and the other gets SLOT_TAKEN', async () => {
    const w = makeWorld(['w1', 'w2'], 1);
    w.interfereSkip = 1;
    w.interfere = async () => void (await claimSlot(w2, slotPath(1), w.runtime));
    const e = await errorOf(claimSlot(w1, slotPath(1), w.runtime));
    expect(e.code).toBe('SLOT_TAKEN');
    expect(w.store.at(assignmentOf(1))).toMatchObject({ assigneeId: 'w2' });
    expect(booked(w, 'w1')).toEqual([]);
    expect(ledger(w, 'w1')).toBeUndefined();
    expect(booked(w, 'w2')).toHaveLength(1);
  });

  it('a retry reads everything again: a busy time added during the first attempt is seen by the second', async () => {
    const w = makeWorld(['w1'], 1);
    w.interfereSkip = 1;
    w.interfere = () => {
      const busy = [{ kind: 'once', startsAt: START - 600_000, endsAt: START + 600_000 }];
      w.store.seed(bookingOf('w1'), emptyBooking({ busyIntervals: busy, version: 2 }));
      return Promise.resolve();
    };
    const e = await errorOf(claimSlot(w1, slotPath(1), w.runtime));
    expect(e).toMatchObject({ code: 'NOT_ELIGIBLE', reason: 'TIME_CONFLICT' });
    expect(w.attempts).toBe(3);
    expect(w.sleeps).toHaveLength(1);
  });

  it('[R-CLM-018] gives up with BUSY_RETRY after 5 retries and backs off with jitter', async () => {
    const w = makeWorld();
    w.alwaysContend = true;
    expect(await codeOf(claimSlot(w1, slotPath(1), w.runtime))).toBe('BUSY_RETRY');
    expect(w.attempts).toBe(6);
    expect(w.sleeps).toEqual([15, 30, 60, 120, 240]);
    expect(w.store.at(slotPath(1))).toMatchObject({ state: 'open', version: 1 });
  });
});

describe('claim races and retries (2/2)', () => {
  it('[R-CLM-022] one worker can never end up on two overlapping slots, even racing', async () => {
    const w = makeWorld(['w1'], 1);
    seedEvent(w.store, 'e2', START + 30 * 60_000);
    w.interfereSkip = 1;
    w.interfere = async () => void (await claimSlot(w1, slotPath(1, 'e2'), w.runtime));
    const e = await errorOf(claimSlot(w1, slotPath(1), w.runtime));
    expect(e).toMatchObject({ code: 'NOT_ELIGIBLE', reason: 'TIME_CONFLICT' });
    expect(booked(w, 'w1').map((a) => a.slotPath)).toEqual([slotPath(1, 'e2')]);
    expect(w.store.at(slotPath(1))).toMatchObject({ state: 'open' });
  });

  it('[R-CLM-021] concurrent claims by one worker never pass the weekly or daily cap', async () => {
    const w = makeWorld(['w1'], 1);
    for (let i = 2; i <= 5; i += 1) seedEvent(w.store, `e${i}`, START + (i - 1) * DAY);
    const results = await Promise.all(
      [1, 2, 3, 4, 5].map((i) => codeOf(claimSlot(w1, slotPath(1, `e${i}`), w.runtime))),
    );
    expect(booked(w, 'w1').length).toBeLessThanOrEqual(3);
    expect(results.filter((r) => r === 'OK')).toHaveLength(booked(w, 'w1').length);
    expect(
      results.filter((r) => r !== 'OK').every((r) => ['NOT_ELIGIBLE', 'BUSY_RETRY'].includes(r)),
    ).toBe(true);
  });

  it('refuses a 4th claim in a week with the weekly-cap reason and a 2nd on one day', async () => {
    const w = makeWorld(['w1'], 1);
    for (let i = 2; i <= 4; i += 1) seedEvent(w.store, `e${i}`, START + (i - 1) * DAY);
    seedEvent(w.store, 'e9', START + 5 * 3_600_000);
    expect(await codeOf(claimSlot(w1, slotPath(1), w.runtime))).toBe('OK');
    expect((await errorOf(claimSlot(w1, slotPath(1, 'e9'), w.runtime))).reason).toBe('DAILY_CAP');
    await claimSlot(w1, slotPath(1, 'e2'), w.runtime);
    await claimSlot(w1, slotPath(1, 'e3'), w.runtime);
    expect((await errorOf(claimSlot(w1, slotPath(1, 'e4'), w.runtime))).reason).toBe('WEEKLY_CAP');
  });
});

describe('claim hours and records (1/3)', () => {
  it('[R-HRS-016] ledger minutes equal the sum of the assignments through claims and drops', async () => {
    const w = makeWorld(['w1'], 2);
    seedEvent(w.store, 'e2', START + 2 * DAY, 1, 90);
    for (const s of [slotPath(1), slotPath(1, 'e2')]) await claimSlot(w1, s, w.runtime);
    expect(ledger(w, 'w1')?.workMinutes).toBe(90 + 90);
    await releaseSlot(w1, slotPath(1), w.runtime);
    await claimSlot(w1, slotPath(2), w.runtime);
    const sum = booked(w, 'w1').reduce((n, a) => n + a.minutes, 0);
    expect(sum).toBe(90 + 90);
    expect(ledger(w, 'w1')?.workMinutes).toBe(sum);
    expect(
      ledger(w, 'w1')
        ?.entries.map((e) => e.slotPath)
        .sort(),
    ).toEqual(
      booked(w, 'w1')
        .map((a) => a.slotPath)
        .sort(),
    );
  });

  it('[R-HRS-034] refuses a claim that would pass the hard limit, with HOUR_CAP_HARD', async () => {
    const w = makeWorld(['w1'], 1);
    w.store.seed(ledgerOf('w1'), {
      allocatedByUnit: { u1: 0 },
      workMinutes: 1140,
      version: 1,
      entries: [{ slotPath: `${UNIT_PATH}/events/e0/slots/s1`, unitId: 'u1', minutes: 1140 }],
    });
    w.store.seedMember(`${UNIT_PATH}/memberships/w1`, {
      roles: ['worker'],
      active: true,
      defaultGradingMinutesPerWeek: 0,
    });
    expect(await codeOf(claimSlot(w1, slotPath(1), w.runtime))).toBe('HOUR_CAP_HARD');
    expect(ledger(w, 'w1')?.workMinutes).toBe(1140);
    expect(w.store.at(slotPath(1))).toMatchObject({ state: 'open' });
  });
});

describe('claim hours and records (2/3)', () => {
  it('writes audit entries and events with slot paths, minutes and states only, no busy times', async () => {
    const w = makeWorld(['w1'], 1);
    const busy = [{ kind: 'weekly', isoWeekday: 1, startMinute: 777, endMinute: 888 }];
    w.store.seed(bookingOf('w1'), emptyBooking({ busyIntervals: busy }));
    await claimSlot(w1, slotPath(1), w.runtime);
    await releaseSlot(w1, slotPath(1), w.runtime);
    const { audit, events } = trailDocs(w.store);
    const mine = audit.filter((a) => String(a['action']).startsWith('slot.'));
    expect(mine.map((a) => a['action'])).toEqual(['slot.claimed', 'slot.released']);
    expect(mine[1]).toMatchObject({
      reason: 'worker_drop',
      categories: ['bookings'],
      subjectIds: ['w1'],
    });
    expect(events.map((e) => e['type'])).toEqual(
      expect.arrayContaining(['slot.claimed', 'slot.released']),
    );
    const text = JSON.stringify([audit, events]);
    expect(text).not.toMatch(/startMinute|777|888|weekly|busy/);
  });
});

describe('claim hours and records (3/3)', () => {
  it('an expired hold by another worker counts as open, a live one blocks, your own is cleared', async () => {
    const w = makeWorld(['w1', 'w2'], 1);
    const hold = (by: string, until: number) => {
      w.store.seed(slotPath(1), { ...w.store.at(slotPath(1)), holdUntil: iso(until) });
      w.store.seed(assignmentOf(1), {
        assigneeId: null,
        hostIds: ['h1'],
        claimedAt: null,
        holdBy: by,
      });
    };
    hold('w2', NOW + 60_000);
    expect((await errorOf(claimSlot(w1, slotPath(1), w.runtime))).reason).toBe('HOLD_BY_OTHER');
    w.clock = NOW + 120_000;
    expect(await codeOf(claimSlot(w1, slotPath(1), w.runtime))).toBe('OK');
    await releaseSlot(w1, slotPath(1), w.runtime);
    w.store.seed(
      bookingOf('w2'),
      emptyBooking({ activeHold: { slotPath: slotPath(1), until: NOW + 999_999 } }),
    );
    hold('w2', NOW + 999_999);
    await claimSlot(w2, slotPath(1), w.runtime);
    expect(w.store.at(bookingOf('w2'))).toMatchObject({ activeHold: null });
    expect(w.store.at(assignmentOf(1))).toMatchObject({ assigneeId: 'w2', holdBy: null });
  });
});
