import { expect, it } from 'vitest';
import { claimSlot } from './claim';
import { eligibilityFor, eligibleAmong, MAX_ELIGIBILITY_SLOTS, readOnlyHours } from './eligible';
import type { EligibilityReader } from './eligible';
import {
  bookingOf,
  ctxOf,
  EVENT_PATH,
  makeWorld,
  seedEvent,
  slotPath,
  START,
  UNIT_PATH,
  DAY,
} from './testing.fakes';
import type { World } from './testing.fakes';

const readerOf = (w: World): EligibilityReader => {
  const { tx } = w.store.begin();
  return { ...w.store.reader(() => new Date(w.clock)), listMemberships: tx.listMemberships };
};

it('[R-ALR-007] lists only the workers who could claim a slot of the event now', async () => {
  const w = makeWorld(['w1', 'w2', 'w3'], 2);
  w.store.seed(bookingOf('w2'), {
    ...w.store.at<object>(bookingOf('w2')),
    enrolledOfferingIds: ['off1'],
  });
  const found = await eligibleAmong(readerOf(w), EVENT_PATH, ['w1', 'w2', 'w3']);
  expect(found).toEqual(['w1', 'w3']);
});

it('[R-ALR-007] leaves out a worker with no booking record, and everyone when nothing is open', async () => {
  const w = makeWorld(['w1'], 1);
  expect(await eligibleAmong(readerOf(w), EVENT_PATH, ['w1', 'nobody'])).toEqual(['w1']);
  await claimSlot(ctxOf('w1'), slotPath(1), w.runtime);
  expect(await eligibleAmong(readerOf(w), EVENT_PATH, ['w1'])).toEqual([]);
});

it('[R-ALR-007] leaves out a worker over the weekly claim cap', async () => {
  const w = makeWorld(['w1'], 1);
  seedEvent(w.store, 'e2', START + DAY);
  await claimSlot(ctxOf('w1'), slotPath(1, 'e2'), w.runtime);
  const policy = w.store.at<Record<string, unknown>>(`${UNIT_PATH}/policies/current`);
  w.store.seed(`${UNIT_PATH}/policies/current`, { ...policy, weeklyClaimCap: 1 });
  expect(await eligibleAmong(readerOf(w), EVENT_PATH, ['w1'])).toEqual([]);
});

it('[R-ALR-007] fails closed on a malformed event path, a malformed slot and too many slots', async () => {
  const w = makeWorld(['w1'], 1);
  await expect(eligibleAmong(readerOf(w), 'orgs/o1', ['w1'])).rejects.toMatchObject({
    code: 'INVALID_INPUT',
  });
  w.store.seed(slotPath(1), { state: 'bogus' });
  await expect(eligibleAmong(readerOf(w), EVENT_PATH, ['w1'])).rejects.toThrow();
  const many = makeWorld(['w1'], MAX_ELIGIBILITY_SLOTS + 1);
  await expect(eligibleAmong(readerOf(many), EVENT_PATH, ['w1'])).rejects.toThrow('TOO_MANY');
});

it('[R-ALR-007] never writes: the hours view gets a transaction that refuses a write', async () => {
  const w = makeWorld(['w1'], 1);
  const tx = readOnlyHours(readerOf(w));
  expect(() => tx.set('orgs/o1/x', {})).toThrow('READ_ONLY');
  expect(await tx.get(bookingOf('w1'))).toBeDefined();
  const before = JSON.stringify(w.store.paths(''));
  await eligibleAmong(readerOf(w), EVENT_PATH, ['w1']);
  expect(JSON.stringify(w.store.paths(''))).toBe(before);
});

it('[R-ALR-007] fails closed on a malformed booking record and on a failing read', async () => {
  const w = makeWorld(['w1'], 1);
  w.store.seed(bookingOf('w1'), { assignments: 'nope' });
  await expect(eligibleAmong(readerOf(w), EVENT_PATH, ['w1'])).rejects.toMatchObject({
    code: 'RECORD_INVALID',
  });
  const broken = readerOf(makeWorld(['w1'], 1));
  const failing: EligibilityReader = {
    ...broken,
    listMemberships: () => Promise.reject(new Error('READ_FAILED')),
  };
  await expect(eligibleAmong(failing, EVENT_PATH, ['w1'])).rejects.toThrow('READ_FAILED');
});

it('[R-API-012] says why one worker cannot take a slot, and ok when they can', async () => {
  const w = makeWorld(['w1', 'w2'], 1);
  w.store.seed(bookingOf('w2'), {
    ...w.store.at<object>(bookingOf('w2')),
    enrolledOfferingIds: ['off1'],
  });
  expect(await eligibilityFor(readerOf(w), EVENT_PATH, 'w1')).toEqual({ ok: true });
  expect(await eligibilityFor(readerOf(w), EVENT_PATH, 'w2')).toEqual({
    ok: false,
    reason: 'ENROLLED_IN_OFFERING',
  });
  expect(await eligibilityFor(readerOf(w), EVENT_PATH, 'nobody')).toEqual({
    ok: false,
    reason: 'BOOKING_RECORD_MISSING',
  });
  await claimSlot(ctxOf('w1'), slotPath(1), w.runtime);
  expect(await eligibilityFor(readerOf(w), EVENT_PATH, 'w2')).toEqual({
    ok: false,
    reason: 'SLOT_TAKEN',
  });
});

it('[R-API-012] gives the API code when the reason is a code of its own, and fails closed on a fault', async () => {
  const w = makeWorld(['w1'], 1);
  w.store.seed(EVENT_PATH, { ...w.store.at<object>(EVENT_PATH), status: 'scheduled' });
  expect(await eligibilityFor(readerOf(w), EVENT_PATH, 'w1')).toEqual({
    ok: false,
    reason: 'EVENT_NOT_LOCKED',
  });
  w.store.seed(slotPath(1), { state: 'nonsense' });
  await expect(eligibilityFor(readerOf(w), EVENT_PATH, 'w1')).rejects.toMatchObject({
    code: 'RECORD_INVALID',
  });
  await expect(eligibilityFor(readerOf(w), 'bad', 'w1')).rejects.toMatchObject({
    code: 'INVALID_INPUT',
  });
});

it('[R-API-012] a damaged booking record, or any other fault while judging a person, is thrown', async () => {
  const w = makeWorld(['w1'], 1);
  w.store.seed(bookingOf('w1'), { assignments: 'nonsense' });
  await expect(eligibilityFor(readerOf(w), EVENT_PATH, 'w1')).rejects.toMatchObject({
    code: 'RECORD_INVALID',
  });
  const fresh = makeWorld(['w1'], 1);
  const broken = {
    ...readerOf(fresh),
    listMemberships: () => Promise.reject(new Error('store down')),
  };
  await expect(eligibilityFor(broken, EVENT_PATH, 'w1')).rejects.toThrow('store down');
});
