import { expect, it } from 'vitest';
import { slotsClaim } from './api-claim';
import { noticesChange } from './api-notices';
import { EVENT_PATH, NOW, START, iso, makeApi } from './api-world.fakes';
import type { ApiWorld } from './api-world.fakes';

const notice = (w: ApiWorld, eventPath: unknown = EVENT_PATH) =>
  noticesChange('tok', { eventPath }, w.rt);
const failure = async (p: Promise<unknown>) => {
  try {
    await p;
  } catch (e) {
    return e as { code: string; message: string };
  }
  throw new Error('expected failure');
};

function changed(w: ApiWorld) {
  w.store.seed('orgs/o1/locations/r2', { name: 'Peterson Hall', code: '101' });
  w.store.seed(`${EVENT_PATH}/private/lastChange`, {
    version: 4,
    changedAt: iso(NOW + 1000),
    before: { startsAt: iso(START), endsAt: iso(START + 3_600_000), locationIds: ['r1'] },
    after: {
      startsAt: iso(START + 3_600_000),
      endsAt: iso(START + 7_200_000),
      locationIds: ['r2'],
    },
  });
}

it('[R-API-007] notices.change: shows the old and new time and room to a worker with a spot', async () => {
  const w = makeApi();
  await slotsClaim('tok', { eventPath: EVENT_PATH }, w.rt);
  changed(w);
  expect(await notice(w)).toEqual({
    released: false,
    courseCode: 'CS 101',
    title: 'midterm',
    was: { startsAt: iso(START), endsAt: iso(START + 3_600_000), room: 'GMCS' },
    now: {
      startsAt: iso(START + 3_600_000),
      endsAt: iso(START + 7_200_000),
      room: 'Peterson Hall',
    },
  });
});

it('[R-API-007] notices.change: shows it to a host of the event', async () => {
  const w = makeApi();
  changed(w);
  w.as('h1', 'host');
  expect(await notice(w)).toHaveProperty('courseCode', 'CS 101');
});

it('[R-API-007] notices.change: gives one refusal to a worker with no spot, a host of another exam, a bad path and an unknown event', async () => {
  const w = makeApi();
  changed(w);
  w.as('w2');
  const answers = [
    await failure(notice(w)),
    await failure(notice(w, 'orgs/o1/units/u1/events/nope')),
    await failure(notice(w, 'not a path')),
    await failure(notice(w, 'orgs/other/units/u1/events/e1')),
  ];
  for (const a of answers) expect(a).toMatchObject({ code: 'NOT_AUTHORIZED' });
  expect(new Set(answers.map((a) => a.message)).size).toBe(1);
  w.store.seed(EVENT_PATH, { ...w.store.at(EVENT_PATH), hostIds: ['hx'] });
  w.as('h1', 'host');
  expect((await failure(notice(w))).code).toBe('NOT_AUTHORIZED');
});

it('[R-API-007] notices.change: refuses an event that never changed with the same answer, and a signed-out caller', async () => {
  const w = makeApi();
  await slotsClaim('tok', { eventPath: EVENT_PATH }, w.rt);
  expect((await failure(notice(w))).code).toBe('NOT_AUTHORIZED');
  w.ctx = null;
  expect((await failure(notice(w))).code).toBe('SESSION_EXPIRED');
});

it('[R-API-007] notices.change: refuses a missing or extra field', async () => {
  const w = makeApi();
  expect((await failure(noticesChange('tok', {}, w.rt))).message).toBe('The request is not valid.');
  expect((await failure(noticesChange('tok', { eventPath: EVENT_PATH, x: 1 }, w.rt))).message).toBe(
    'The request is not valid.',
  );
});

it('[R-API-016] a worker whose spot this change released may open the notice, marked as released', async () => {
  const w = makeApi();
  changed(w);
  w.as('w2');
  expect((await failure(notice(w))).code).toBe('NOT_AUTHORIZED');
  w.store.seed('orgs/o1/people/w2/releasedByChange/e1', {
    reason: 'time_conflict',
    releasedAt: iso(NOW + 2000),
  });
  expect(await notice(w)).toMatchObject({ released: true, courseCode: 'CS 101' });
  w.as('w1');
  expect((await failure(notice(w))).code).toBe('NOT_AUTHORIZED');
});

it('[R-API-016] a release note opens nothing for a person who is not a worker of the unit', async () => {
  const w = makeApi();
  changed(w);
  w.store.seed('orgs/o1/people/h1/releasedByChange/e1', { reason: 'event_moved', releasedAt: 'x' });
  w.ctx = { orgId: 'o1', pid: 'w2', oa: false, units: { u1: ['host'] } };
  expect((await failure(notice(w))).code).toBe('NOT_AUTHORIZED');
});

it('[R-API-007] the page may ask with the unit and event only, and always gets the caller’s own organization', async () => {
  const w = makeApi();
  await slotsClaim('tok', { eventPath: EVENT_PATH }, w.rt);
  changed(w);
  expect(await notice(w, 'units/u1/events/e1')).toHaveProperty('courseCode', 'CS 101');
  expect((await failure(notice(w, 'units/u1/events/nope'))).code).toBe('NOT_AUTHORIZED');
  expect((await failure(notice(w, 'units/u1/events/e1/slots/s1'))).code).toBe('NOT_AUTHORIZED');
});
