import { expect, it } from 'vitest';
import { claimSlot } from '../claim';
import { clearLapsedHold, sweepLapsedHolds } from '../clear-holds';
import type { HeldSlotSource } from '../clear-holds';
import { holdSlot } from '../hold';
import {
  bookingOf,
  ctxOf,
  emptyBooking,
  errorOf,
  slotPath,
  START,
  trailDocs,
} from '../testing.fakes';
import { ask, doc, overWorld } from './testing.fakes';

const MIN = 60_000;
type W = ReturnType<typeof overWorld>;
const source = (...paths: string[]): HeldSlotSource => ({
  async *heldSlots() {
    for (const p of paths) yield p;
  },
});

async function heldWorld(): Promise<W> {
  const w = overWorld({ slots: 2, grades: { w2: 100 } });
  w.store.seed('orgs/o1/flags/current', { overCapRequestsEnabled: true, surveysEnabled: true });
  w.store.seed(bookingOf('w2'), emptyBooking({ pendingSurveyCount: 1 }));
  w.clock = START - 48 * 3_600_000;
  await holdSlot(ctxOf('w2'), slotPath(2), w.runtime);
  return w;
}

// a lapsed ordinary hold stops showing as held within the minute (T-56)
it('[R-SRV-014] the sweeper clears held on the public slot once an ordinary hold has run out', async () => {
  const w = await heldWorld();
  const before = doc(w, slotPath(2)) as { version: number };
  expect(await clearLapsedHold(slotPath(2), w.runtime)).toBe(false); // still running
  w.clock += 3 * MIN;
  expect(await sweepLapsedHolds(source(slotPath(2)), w.runtime)).toEqual({
    cleared: 1,
    failed: [],
  });
  expect(doc(w, slotPath(2))).toMatchObject({
    state: 'open',
    held: false,
    updatedBy: 'system',
    version: before.version + 1,
  });
  expect(w.store.at(`${slotPath(2)}/private/hold`)).toBeUndefined();
  const logged = trailDocs(w.store).audit.filter((a) => a['action'] === 'slot.holdLapsed');
  expect(logged).toMatchObject([{ target: slotPath(2), subjectIds: ['w2'] }]);
  expect(await clearLapsedHold(slotPath(2), w.runtime)).toBe(false); // a repeat does nothing
  expect(trailDocs(w.store).audit.filter((a) => a['action'] === 'slot.holdLapsed')).toHaveLength(1);
});

it('[R-SRV-014] correctness never depends on the sweeper: a claim over a lapsed hold still succeeds', async () => {
  const w = await heldWorld();
  w.clock += 3 * MIN;
  w.store.seed(bookingOf('w1'), emptyBooking());
  w.store.seed('orgs/o1/units/u1/memberships/w1', {
    roles: ['worker'],
    workerAccess: {
      startsAt: '2020-01-01T00:00:00.000Z',
      endsAt: '2099-01-01T00:00:00.000Z',
      kind: 'term',
      termIds: [],
      setBy: 'import',
      noticeSentFor: null,
    },
    active: true,
    defaultGradingMinutesPerWeek: 0,
  });
  expect(doc(w, slotPath(2))).toMatchObject({ held: true });
  expect((await claimSlot(ctxOf('w1'), slotPath(2), w.runtime)).state).toBe('assigned');
});

it('[R-SRV-014] a request hold is left to the request sweep, and an unheld slot is left alone', async () => {
  const w = overWorld();
  const r = await ask(w);
  w.clock += 3 * MIN;
  expect(await clearLapsedHold(r.slotPath, w.runtime)).toBe(false);
  expect(doc(w, r.slotPath)).toMatchObject({ held: true });
  expect(await clearLapsedHold(slotPath(2), w.runtime)).toBe(false);
});

it('[R-SRV-014] a slot that fails is counted and the rest are still cleared', async () => {
  const w = await heldWorld();
  w.clock += 3 * MIN;
  w.store.seed(`${slotPath(1)}`, { state: 'nonsense' });
  const out = await sweepLapsedHolds(source(slotPath(1), slotPath(2), 'bad'), w.runtime);
  expect(out.cleared).toBe(1);
  expect(out.failed.map((f) => f.code)).toEqual(['RECORD_INVALID', 'INVALID_INPUT']);
  expect((await errorOf(clearLapsedHold('bad', w.runtime))).code).toBe('INVALID_INPUT');
});

it('[R-SRV-014] a failure that carries no code is still counted', async () => {
  const w = await heldWorld();
  const broken = { ...w.runtime, transact: () => Promise.reject(new Error('boom')) };
  const out = await sweepLapsedHolds(source(slotPath(2)), broken as typeof w.runtime);
  expect(out).toEqual({ cleared: 0, failed: [{ path: slotPath(2), code: 'Error' }] });
});
