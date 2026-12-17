import { describe, expect, it } from 'vitest';
import { claimSlot } from './claim';
import { holdSlot } from './hold';
import {
  assignmentOf,
  bookingOf,
  codeOf,
  ctxOf,
  DAY,
  emptyBooking,
  errorOf,
  iso,
  makeWorld,
  slotPath,
  START,
  trailDocs,
} from './testing.fakes';
import type { World } from './testing.fakes';

const [w1, w2] = [ctxOf('w1'), ctxOf('w2')];
const HOUR = 3_600_000;

function surveyWorld(slots = 1): World {
  const w = makeWorld(['w1', 'w2'], slots);
  w.store.seed('orgs/o1/flags/current', { surveysEnabled: true });
  w.store.seed(bookingOf('w1'), emptyBooking({ pendingSurveyCount: 1 }));
  w.clock = START - 48 * HOUR;
  return w;
}

describe('holdSlot (1/4)', () => {
  it('[R-SRV-014] reserves an open slot for exactly 2 minutes and records it everywhere', async () => {
    const w = surveyWorld();
    const r = await holdSlot(w1, slotPath(1), w.runtime);
    expect(r).toEqual({
      slotPath: slotPath(1),
      holdUntil: iso(w.clock + 120_000),
      existing: false,
    });
    expect(w.store.at(slotPath(1))).toMatchObject({ state: 'open', held: true, version: 2 });
    expect(w.store.at(assignmentOf(1))).toEqual({
      assigneeId: null,
      hostIds: ['h1'],
      claimedAt: null,
    });
    expect(w.store.at(`${slotPath(1)}/private/hold`)).toEqual({
      holderId: 'w1',
      until: w.clock + 120_000,
      requestId: null,
    });
    expect(w.store.at(bookingOf('w1'))).toMatchObject({
      activeHold: { slotPath: slotPath(1), until: w.clock + 120_000 },
      holdsToday: 1,
      holdsDayKey: '2027-03-08',
    });
    expect(trailDocs(w.store).audit.map((a) => a['action'])).toContain('slot.held');
  });

  it('[R-SRV-014] blocks others until the hold ends, then every read treats the slot as open', async () => {
    const w = surveyWorld();
    await holdSlot(w1, slotPath(1), w.runtime);
    w.clock += 119_000;
    expect((await errorOf(claimSlot(w2, slotPath(1), w.runtime))).reason).toBe('HOLD_BY_OTHER');
    w.clock += 1_000;
    expect(await codeOf(claimSlot(w2, slotPath(1), w.runtime))).toBe('OK');
    expect(w.store.at(assignmentOf(1))).toMatchObject({ assigneeId: 'w2' });
  });
});

describe('holdSlot (2/4)', () => {
  it('holding the slot you already hold returns the same end time and writes nothing', async () => {
    const w = surveyWorld();
    const first = await holdSlot(w1, slotPath(1), w.runtime);
    const commits = w.store.commits.length;
    w.clock += 30_000;
    const again = await holdSlot(w1, slotPath(1), w.runtime);
    expect(again).toMatchObject({ holdUntil: first.holdUntil, existing: true });
    expect(w.store.commits.length).toBe(commits);
  });

  it('a hold never lifts the survey gate', async () => {
    const w = surveyWorld();
    await holdSlot(w1, slotPath(1), w.runtime);
    expect(await errorOf(claimSlot(w1, slotPath(1), w.runtime))).toMatchObject({
      code: 'NOT_ELIGIBLE',
      reason: 'SURVEY_PENDING',
    });
  });

  it('never offers a hold when surveys are switched off, or when nothing is pending', async () => {
    const off = surveyWorld();
    off.store.seed('orgs/o1/flags/current', { surveysEnabled: false });
    expect(await errorOf(holdSlot(w1, slotPath(1), off.runtime))).toMatchObject({
      code: 'HOLD_NOT_ALLOWED',
      reason: 'NO_PENDING_SURVEY',
    });
    const none = surveyWorld();
    none.store.seed(bookingOf('w1'), emptyBooking());
    expect((await errorOf(holdSlot(w1, slotPath(1), none.runtime))).reason).toBe(
      'NO_PENDING_SURVEY',
    );
    const missing = surveyWorld();
    missing.store.docs.delete('orgs/o1/flags/current');
    expect((await errorOf(holdSlot(w1, slotPath(1), missing.runtime))).reason).toBe(
      'NO_PENDING_SURVEY',
    );
  });
});

describe('holdSlot (3/4)', () => {
  it('refuses a hold outside the 72-hour window, on a taken slot, and for a second slot', async () => {
    const far = surveyWorld();
    far.clock = START - 100 * HOUR;
    expect((await errorOf(holdSlot(w1, slotPath(1), far.runtime))).reason).toBe('OUTSIDE_WINDOW');
    const w = surveyWorld(2);
    await claimSlot(w2, slotPath(2), w.runtime);
    expect((await errorOf(holdSlot(w1, slotPath(2), w.runtime))).reason).toBe('NOT_ELIGIBLE');
    await holdSlot(w1, slotPath(1), w.runtime);
    expect(await errorOf(holdSlot(w1, slotPath(2), w.runtime))).toMatchObject({
      code: 'HOLD_NOT_ALLOWED',
    });
  });

  it('allows at most 3 holds a day and restarts the count the next day', async () => {
    const w = surveyWorld(1);
    const mine = (until: number, n: number, day: string) =>
      emptyBooking({
        pendingSurveyCount: 1,
        activeHold: { slotPath: 'orgs/o1/units/u1/events/e1/slots/s9', until },
        holdsToday: n,
        holdsDayKey: day,
      });
    w.store.seed(bookingOf('w1'), mine(w.clock - 1, 3, '2027-03-08'));
    expect((await errorOf(holdSlot(w1, slotPath(1), w.runtime))).reason).toBe('DAILY_LIMIT');
    w.store.seed(bookingOf('w1'), mine(w.clock - 1, 3, '2027-03-07'));
    await holdSlot(w1, slotPath(1), w.runtime);
    expect(w.store.at(bookingOf('w1'))).toMatchObject({ holdsToday: 1, holdsDayKey: '2027-03-08' });
    w.clock += 200_000;
    w.store.seed(slotPath(1), { ...w.store.at(slotPath(1)), held: false });
    w.store.seed(bookingOf('w1'), mine(w.clock - 1, 1, '2027-03-08'));
    await holdSlot(w1, slotPath(1), w.runtime);
    expect(w.store.at(bookingOf('w1'))).toMatchObject({ holdsToday: 2 });
    expect(DAY).toBe(86_400_000);
  });
});

describe('holdSlot (4/4)', () => {
  it('refuses a caller without the worker role', async () => {
    const w = surveyWorld();
    expect(await codeOf(holdSlot(ctxOf('w1', 'host'), slotPath(1), w.runtime))).toBe(
      'NOT_AUTHORIZED',
    );
  });
});

describe('holdSlot and checked-in slots', () => {
  it('a checked-in slot cannot be held: it counts as taken', async () => {
    const w = surveyWorld();
    w.store.seed(slotPath(1), { ...w.store.at(slotPath(1)), state: 'checked_in' });
    expect(await codeOf(holdSlot(w1, slotPath(1), w.runtime))).not.toBe('OK');
  });
});
