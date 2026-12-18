import { MUTABLE_KINDS, TEMPLATES } from '@scheduler/engine-notifications';
import type { TemplateKind } from '@scheduler/engine-notifications';
import { expect, it } from 'vitest';
import { apiCallableCode } from './api-errors';
import { MUTED_KIND, calendarRevoke, prefsGet, prefsUpdateAny } from './api-prefs';
import { notificationsCallableCode } from './notifications-handlers';
import { makeRuntime } from './notifications-runtime.fakes';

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

it('[R-API-017] every notice that is required can never be switched off, by either shape', async () => {
  const { rt } = makeRuntime();
  const required = (Object.keys(TEMPLATES) as TemplateKind[]).filter((k) => !TEMPLATES[k].mutable);
  expect(required.length).toBeGreaterThan(3);
  for (const kind of required) {
    expect(await code(prefsUpdateAny('tW', { muted: [kind] }, rt))).toBe('invalid-argument');
    const full = {
      push: true,
      email: true,
      quietHours: null,
      mutedKinds: [kind],
      digest: 'weekly',
    };
    expect(await code(prefsUpdateAny('tW', full, rt))).toBe('invalid-argument');
  }
  for (const name of Object.keys(MUTED_KIND)) expect(MUTABLE_KINDS).toContain(MUTED_KIND[name]);
});

it('[R-API-017] examReminder mutes event_reminder and nothing else', async () => {
  const { rt, docs } = makeRuntime();
  expect(MUTED_KIND['examReminder']).toBe('event_reminder');
  expect(Object.values(MUTED_KIND)).not.toContain('slot_claimed');
  const out = await prefsUpdateAny('tW', { muted: ['examReminder'] }, rt);
  expect(out).toMatchObject({ muted: ['examReminder'] });
  expect(docs.get(`${PEER}/prefs/notifications`)).toMatchObject({ mutedKinds: ['event_reminder'] });
});

it('[R-API-017] only the names of the four switches count: inherited names are refused', async () => {
  const { rt } = makeRuntime();
  for (const bad of ['constructor', '__proto__', 'toString', 'hasOwnProperty'])
    expect(await code(prefsUpdateAny('tW', { muted: [bad] }, rt))).toBe('invalid-argument');
});

it('[R-API-017] an ISA has no "a spot reopens" switch: it is refused for a worker and allowed for a host', async () => {
  const { rt, identity } = makeRuntime();
  expect(await code(prefsUpdateAny('tW', { muted: ['slotReopened'] }, rt))).toBe(
    'invalid-argument',
  );
  const path = 'orgs/orgA/units/u1/memberships/workerA';
  identity.put(path, { ...identity.docs.get(path), roles: ['worker', 'host'] });
  expect(await prefsUpdateAny('tW', { muted: ['slotReopened'] }, rt)).toMatchObject({
    muted: ['slotReopened'],
  });
});

it('[R-API-011] prefs.get allows 60 calls a minute per person, then waits', async () => {
  const { rt } = makeRuntime();
  for (let i = 0; i < 60; i += 1) await prefsGet('tW', {}, rt);
  const wait = async () => {
    try {
      await prefsGet('tW', {}, rt);
    } catch (e) {
      return apiCallableCode(e);
    }
    return undefined;
  };
  expect(await wait()).toMatchObject({ code: 'resource-exhausted', appCode: 'RATE_LIMITED' });
});

it('[R-ACC-038] in the records-only 30 days the screen cannot change notices or end the calendar link', async () => {
  const { rt, identity } = makeRuntime();
  const path = 'orgs/orgA/units/u1/memberships/workerA';
  const m = identity.docs.get(path) as { workerAccess: object };
  const endsAt = new Date(Date.parse('2026-01-05T10:00:00.000Z') - 10 * 86_400_000).toISOString();
  identity.put(path, { ...m, workerAccess: { ...m.workerAccess, endsAt } });
  expect(await code(prefsUpdateAny('tW', { muted: ['slotsOpen'] }, rt))).toBe('permission-denied');
  expect(await code(calendarRevoke('tW', {}, rt))).toBe('permission-denied');
});
