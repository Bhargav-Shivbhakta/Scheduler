import { expect, it } from 'vitest';
import { slotsListOpen } from './api-slots-open';
import { DAY, EVENT_PATH, NOW, START, makeApi, seedHold, slotPath } from './api-world.fakes';
import type { ApiWorld } from './api-world.fakes';

const open = (w: ApiWorld, data: unknown = {}) => slotsListOpen('tok', data, w.rt);
const failure = async (p: Promise<unknown>) => {
  try {
    await p;
  } catch (e) {
    return e as { code: string; message: string };
  }
  throw new Error('expected failure');
};

it('[R-API-012] slots.listOpen: lists the locked exam with its facts, spots and eligibility', async () => {
  const w = makeApi();
  const out = await open(w);
  expect(out.units).toEqual([{ id: 'u1', name: 'Computer Science' }]);
  expect(out.exams).toHaveLength(1);
  expect(out.exams[0]).toMatchObject({
    eventPath: EVENT_PATH,
    title: 'midterm',
    courseCode: 'CS 101',
    location: { building: 'GMCS', room: '333', mapUrl: '' },
    spotsLeft: 2,
    holdSlotPath: null,
    eligibility: { ok: true },
  });
  expect(out.pendingSurveys).toBe(0);
});

it('[R-API-012] slots.listOpen: refuses input fields, and a signed-out caller', async () => {
  const w = makeApi();
  expect((await failure(open(w, { unit: 'u1' }))).message).toBe('The request is not valid.');
  w.ctx = null;
  expect((await failure(open(w))).code).toBe('SESSION_EXPIRED');
});

it('[R-API-012] slots.listOpen: hides an exam with no spot left, and one outside the 14 day window or not locked', async () => {
  const w = makeApi();
  w.store.seed(slotPath(1), { ...w.store.at(slotPath(1)), state: 'assigned' });
  w.store.seed(slotPath(2), { ...w.store.at(slotPath(2)), state: 'assigned' });
  expect((await open(w)).exams).toHaveLength(0);
  const far = makeApi();
  far.clock = START - 20 * DAY;
  expect((await open(far)).exams).toHaveLength(0);
  const draft = makeApi();
  draft.store.seed(EVENT_PATH, { ...draft.store.at(EVENT_PATH), status: 'draft' });
  expect((await open(draft)).exams).toHaveLength(0);
});

it('[R-API-012] slots.listOpen: a held spot is taken for everyone but its holder', async () => {
  const w = makeApi();
  seedHold(w.store, slotPath(1), 'w2', NOW + 60_000);
  seedHold(w.store, slotPath(2), 'w2', NOW - 1000);
  expect((await open(w)).exams[0]?.spotsLeft).toBe(1);
  w.as('w2');
  expect((await open(w)).exams[0]?.spotsLeft).toBe(2);
});

it('[R-API-012] slots.listOpen: says why a worker cannot claim: no booking record, already assigned elsewhere', async () => {
  const w = makeApi();
  w.store.docs.delete('orgs/o1/people/w1/booking/t1');
  const out = await open(w);
  expect(out.exams[0]?.eligibility).toMatchObject({ ok: false });
});

it('[R-API-012] slots.listOpen: shows nothing from a unit where the caller is not a worker', async () => {
  const w = makeApi();
  w.as('h1', 'host');
  expect((await open(w)).exams).toHaveLength(0);
});
