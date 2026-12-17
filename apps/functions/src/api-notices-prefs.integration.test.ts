import { expect, it } from 'vitest';
import { slotsClaim } from './api-claim';
import { noticesChange } from './api-notices';
import { calendarRevoke, prefsGet, prefsUpdateAny } from './api-prefs';
import { EVENT_PATH, NOW, START, iso, makeApi } from './api-world.fakes';
import type { ApiWorld } from './api-world.fakes';
import { notificationsCallableCode } from './notifications-handlers';
import { makeRuntime } from './notifications-runtime.fakes';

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

const code = async (p: Promise<unknown>) => {
  try {
    await p;
    return 'ok';
  } catch (e) {
    return notificationsCallableCode(e).code;
  }
};
const PEER = 'orgs/orgA/people/workerA';

it('[R-API-015] prefs and calendar link: reads defaults for a new person', async () => {
  const { rt } = makeRuntime();
  expect(await prefsGet('tW', {}, rt)).toEqual({ muted: [], calendarFeedActive: false });
  expect(await code(prefsGet('tW', { a: 1 }, rt))).toBe('invalid-argument');
  expect(await code(prefsGet(undefined, {}, rt))).toBe('permission-denied');
});

it('[R-API-015] prefs and calendar link: mutes the four optional notices and reads them back', async () => {
  const { rt } = makeRuntime();
  const out = (await prefsUpdateAny('tW', { muted: ['slotsOpen', 'weeklySummary'] }, rt)) as {
    muted: string[];
  };
  expect(out.muted.sort()).toEqual(['slotsOpen', 'weeklySummary']);
  expect((await prefsGet('tW', {}, rt)).muted.sort()).toEqual(['slotsOpen', 'weeklySummary']);
  expect(await prefsUpdateAny('tW', { muted: [] }, rt)).toMatchObject({ muted: [] });
});

it('[R-API-015] prefs and calendar link: refuses a required notice, a wrong type and extra fields', async () => {
  const { rt } = makeRuntime();
  for (const bad of [
    { muted: ['unfilled_72'] },
    { muted: ['slotsOpen', 5] },
    { muted: 'slotsOpen' },
    { muted: [], extra: 1 },
  ])
    expect(await code(prefsUpdateAny('tW', bad, rt))).toBe('invalid-argument');
});

it('[R-API-015] prefs and calendar link: still takes the full engine shape', async () => {
  const { rt, docs } = makeRuntime();
  const full = { push: true, email: false, quietHours: null, mutedKinds: [], digest: 'off' };
  await prefsUpdateAny('tW', full, rt);
  expect(docs.get(`${PEER}/prefs/notifications`)).toMatchObject({ digest: 'off' });
});

it('[R-API-015] prefs and calendar link: revokes the calendar link, audits it once, and answers the same when asked twice', async () => {
  const { rt, docs } = makeRuntime();
  docs.set(`${PEER}/feed/current`, { hash: 'h1' });
  docs.set('orgs/orgA/calendarFeeds/h1', { personId: 'workerA' });
  expect(await prefsGet('tW', {}, rt)).toMatchObject({ calendarFeedActive: true });
  expect(await calendarRevoke('tW', {}, rt)).toEqual({ revoked: true });
  expect(docs.has(`${PEER}/feed/current`)).toBe(false);
  expect(docs.has('orgs/orgA/calendarFeeds/h1')).toBe(false);
  expect(await calendarRevoke('tW', {}, rt)).toEqual({ revoked: true });
  const entries = [...docs.entries()].filter(
    ([p, d]) => p.includes('/audit/') && (d as { action?: string }).action === 'feed.revoked',
  );
  expect(entries).toHaveLength(1);
  expect(await code(calendarRevoke('tW', { a: 1 }, rt))).toBe('invalid-argument');
  expect(await code(calendarRevoke(undefined, {}, rt))).toBe('permission-denied');
});
