import { WORKER_TEXT_VERSION } from '@scheduler/engine-booking';
import { expect, it } from 'vitest';
import { slotsClaim, slotsDrop, slotsResolveMove } from './api-claim';
import { eventAssignments } from './booking-handlers';
import { EVENT_PATH, makeApi, slotPath } from './api-world.fakes';
import type { ApiWorld } from './api-world.fakes';

const call = (w: ApiWorld, data: unknown) => slotsClaim('tok', data, w.rt);
const failure = async (p: Promise<unknown>) => {
  try {
    await p;
  } catch (e) {
    return e as { code: string; reason?: string; message: string };
  }
  throw new Error('expected failure');
};
const confirmationOf = (w: ApiWorld, pid: string) =>
  w.store.at(`orgs/o1/people/${pid}/enrolmentConfirmations/off1__t1`);

/** A world where w1 has not yet said "I am not enrolled" (P-42). */
function fresh() {
  const w = makeApi();
  w.store.docs.delete('orgs/o1/people/w1/enrolmentConfirmations/off1__t1');
  return w;
}

it('[R-API-003] slots.claim input: refuses a missing event, extra fields, wrong types and an oversized body', async () => {
  const w = makeApi();
  for (const bad of [
    {},
    null,
    [],
    { eventPath: 5 },
    { eventPath: EVENT_PATH, extra: 1 },
    { eventPath: EVENT_PATH, notEnrolledConfirmed: false },
    { eventPath: EVENT_PATH, notEnrolledConfirmed: 'yes' },
    { eventPath: 'x'.repeat(9000) },
  ])
    expect((await failure(call(w, bad))).message).toBe('The request is not valid.');
});

it('[R-API-003] slots.claim input: a signed-out caller gets SESSION_EXPIRED and nothing is written', async () => {
  const w = makeApi();
  w.ctx = null;
  expect((await failure(call(w, { eventPath: EVENT_PATH }))).code).toBe('SESSION_EXPIRED');
  expect(w.store.commits).toHaveLength(0);
});

it('[R-API-001] a claim needs the not-enrolled yes: is refused with the confirmation code when the yes was never given', async () => {
  const w = fresh();
  const e = await failure(call(w, { eventPath: EVENT_PATH }));
  expect(e.code).toBe('NOT_ENROLLED_CONFIRMATION_REQUIRED');
  expect(w.store.at(slotPath(1))?.['state']).toBe('open');
});

it('[R-API-001] a claim needs the not-enrolled yes: stores the yes, then claims; a repeat claim reports existing', async () => {
  const w = fresh();
  const first = await call(w, { eventPath: EVENT_PATH, notEnrolledConfirmed: true });
  expect(first).toMatchObject({ state: 'assigned', existing: false });
  expect(confirmationOf(w, 'w1')).toMatchObject({ textVersion: 'enrol-v1' });
  const again = await call(w, { eventPath: EVENT_PATH, notEnrolledConfirmed: true });
  expect(again).toMatchObject({ existing: true, slotPath: first.slotPath });
});

it('[R-API-002] the yes survives a lost race: w2 takes the last spot between w1’s yes and w1’s claim', async () => {
  const w = makeApi(['w1', 'w2'], 1);
  w.store.docs.delete(`orgs/o1/people/w1/enrolmentConfirmations/off1__t1`);
  let transactions = 0;
  const racing = {
    ...w.rt,
    booking: {
      ...w.rt.booking,
      transact: async <T>(fn: Parameters<typeof w.rt.booking.transact<T>>[0]) => {
        transactions += 1;
        if (transactions === 2) {
          w.as('w2');
          await slotsClaim('tok', { eventPath: EVENT_PATH }, w.rt);
          w.as('w1');
        }
        return w.rt.booking.transact(fn);
      },
    },
  };
  const e = await failure(
    slotsClaim('tok', { eventPath: EVENT_PATH, notEnrolledConfirmed: true }, racing),
  );
  expect(e.code).toBe('SLOT_TAKEN');
  expect(w.store.at(slotPath(1))).toMatchObject({ state: 'assigned' });
  expect(w.store.at(`${slotPath(1)}/private/assignment`)).toMatchObject({ assigneeId: 'w2' });
  expect(confirmationOf(w, 'w1')).toMatchObject({ textVersion: 'enrol-v1' });
  const audits = w.store
    .paths('orgs/o1/audit/')
    .filter((p) => (w.store.at(p) as { action?: string }).action === 'enrolment.confirmed');
  expect(audits).toHaveLength(1);
});

const overCap = {
  reasonCode: 'no_grading_assigned',
  otherCampusJob: 'no',
  confirmedMaxGradingMinutes: 600,
  confirmationTextVersion: WORKER_TEXT_VERSION,
};

it('[R-API-003] over-20 routing: refuses an unknown wording version, an extra field and a bad reason', async () => {
  const w = makeApi();
  for (const bad of [
    { ...overCap, confirmationTextVersion: 'worker-v0' },
    { ...overCap, extra: 1 },
    { ...overCap, reasonCode: 'nope' },
    { ...overCap, confirmedMaxGradingMinutes: 1201 },
    { ...overCap, otherCampusJob: 'maybe' },
  ])
    expect((await failure(call(w, { eventPath: EVENT_PATH, overCap: bad }))).message).toBe(
      'The request is not valid.',
    );
});

it('[R-API-003] over-20 routing: is refused in a trial organization, before anything is written', async () => {
  const w = makeApi();
  w.store.seed('orgs/o1', { slug: 'a', status: 'active', kind: 'trial' });
  const e = await failure(call(w, { eventPath: EVENT_PATH, overCap }));
  expect(e.code).toBe('NOT_AUTHORIZED');
  expect(w.store.commits).toHaveLength(0);
});

it('slots.drop: drops an own shift and says whether it was late', async () => {
  const w = makeApi();
  const claimed = await call(w, { eventPath: EVENT_PATH });
  const out = await slotsDrop('tok', { slotPath: claimed.slotPath }, w.rt);
  expect(out).toEqual({ slotPath: claimed.slotPath, late: false });
  expect(w.store.at(claimed.slotPath)?.['state']).toBe('open');
});

it('slots.drop: refuses extra fields', async () => {
  const w = makeApi();
  expect((await failure(slotsDrop('tok', { slotPath: slotPath(1), x: 1 }, w.rt))).message).toBe(
    'The request is not valid.',
  );
});

it('[R-API-001] the yes is never shown to the coordinator: an admin read of the event’s assignments carries no confirmation', async () => {
  const w = fresh();
  await call(w, { eventPath: EVENT_PATH, notEnrolledConfirmed: true });
  w.as('a1', 'unit_admin');
  const out = await eventAssignments('tok', { eventPath: EVENT_PATH }, w.rt);
  const text = JSON.stringify(out);
  expect(text).not.toContain('enrol');
  expect(text).not.toContain('textVersion');
});

const keep = {
  reasonCode: 'no_grading_assigned',
  otherCampusJob: 'no',
  confirmedMaxGradingMinutes: 600,
  confirmationTextVersion: WORKER_TEXT_VERSION,
};
const move = (w: ApiWorld, data: unknown) => slotsResolveMove('tok', data, w.rt);

it('[R-API-003] slots.resolveMove: refuses a bad choice, a keep without numbers and a release with numbers', async () => {
  const w = makeApi();
  for (const bad of [
    { slotPath: slotPath(1), choice: 'stay' },
    { slotPath: slotPath(1), choice: 'keep' },
    { slotPath: slotPath(1), choice: 'release', overCap: keep },
    { slotPath: slotPath(1) },
  ])
    expect((await failure(move(w, bad))).message).toBe('The request is not valid.');
});

it('[R-API-003] slots.resolveMove: has nothing to decide without the caller’s own open request', async () => {
  const w = makeApi();
  expect((await failure(move(w, { slotPath: slotPath(1), choice: 'release' }))).code).toBe(
    'REQUEST_NOT_FOUND',
  );
});

it('[R-API-003] slots.resolveMove: keep is refused in a trial organization', async () => {
  const w = makeApi();
  w.store.seed('orgs/o1', { slug: 'a', status: 'active', kind: 'trial' });
  expect(
    (await failure(move(w, { slotPath: slotPath(1), choice: 'keep', overCap: keep }))).code,
  ).toBe('NOT_AUTHORIZED');
});
