import { expect, it } from 'vitest';
import {
  ALERTS_SCHEDULE,
  SENDER_SCHEDULE,
  WEEKLY_SCHEDULE,
  alertsJob,
  DEVICE_CLEANUP_SCHEDULE,
  calendarRotateToken,
  deviceCleanupJob,
  devicesRegister,
  devicesUnregister,
  icsRequest,
  notificationsCallableCode,
  notificationsConsumer,
  prefsUpdate,
  quietHoursUpdate,
  senderJob,
  weeklyJob,
} from './notifications-handlers';
import { makeRuntime } from './notifications-runtime.fakes';
import { NotificationsError } from '@scheduler/engine-notifications';

const PREFS = { push: true, email: true, quietHours: null, mutedKinds: [], digest: 'weekly' };
const code = async (p: Promise<unknown>) => {
  try {
    await p;
    return 'ok';
  } catch (e) {
    return notificationsCallableCode(e).code;
  }
};

it('[R-NOT-016] runs the outbox sender every minute', () => {
  expect(SENDER_SCHEDULE).toBe('every 1 minutes');
});

it('[R-ALR-006] runs the unfilled-alerts job every 15 minutes, and the weekly job hourly', () => {
  expect(ALERTS_SCHEDULE).toBe('every 15 minutes');
  expect(WEEKLY_SCHEDULE).toBe('every 60 minutes');
});

it('lets a signed-in worker set only their own preferences', async () => {
  const { rt, docs } = makeRuntime();
  await prefsUpdate('tW', PREFS, rt);
  expect(docs.get('orgs/orgA/people/workerA/prefs/notifications')).toMatchObject({
    digest: 'weekly',
  });
  expect(await code(prefsUpdate(undefined, PREFS, rt))).toBe('permission-denied');
  expect(await code(prefsUpdate('tW', { ...PREFS, mutedKinds: ['unfilled_72'] }, rt))).toBe(
    'invalid-argument',
  );
});

it('gives a new feed link and ends the old one', async () => {
  const { rt, docs } = makeRuntime();
  const a = await calendarRotateToken('tW', rt);
  const b = await calendarRotateToken('tW', rt);
  expect(a.url).toMatch(/^https:\/\/app\.test\/ics\/orgA\.[A-Za-z0-9_-]{43}$/);
  expect(b.url).not.toBe(a.url);
  expect([...docs.keys()].filter((k) => k.includes('/calendarFeeds/'))).toHaveLength(1);
  expect(await code(calendarRotateToken('nope', rt))).toBe('permission-denied');
});

it('lets only an organization admin set the quiet hours', async () => {
  const { rt, docs } = makeRuntime();
  expect(await code(quietHoursUpdate('tW', { start: '22:00', end: '07:00' }, rt))).toBe(
    'permission-denied',
  );
  await quietHoursUpdate('tA', { start: '23:00', end: '06:00' }, rt);
  expect(docs.get('orgs/orgA/notificationSettings/current')).toMatchObject({
    quiet: { startMinute: 1380 },
  });
});

it('maps engine errors to callable codes with plain messages', () => {
  const e = (c: 'INVALID_INPUT' | 'NOT_AUTHORIZED' | 'RECORD_INVALID' | 'CONFLICT' | 'NOT_FOUND') =>
    notificationsCallableCode(new NotificationsError(c, 'A plain sentence.'));
  expect(e('INVALID_INPUT')).toMatchObject({
    code: 'invalid-argument',
    message: 'A plain sentence.',
  });
  expect(e('NOT_AUTHORIZED').code).toBe('permission-denied');
  expect(e('CONFLICT').code).toBe('aborted');
  expect(e('NOT_FOUND').code).toBe('not-found');
  expect(e('RECORD_INVALID')).toMatchObject({
    code: 'internal',
    message: 'Something went wrong. Try again.',
  });
  expect(notificationsCallableCode(new Error('secret detail')).code).toBe('internal');
});

it('runs the sender job: fan-outs first, then due messages', async () => {
  const calls: string[] = [];
  const { rt } = makeRuntime({
    jobs: { listOpen: () => (calls.push('jobs'), Promise.resolve([])) },
    index: { listDue: () => (calls.push('due'), Promise.resolve([])) },
  });
  expect(await senderJob(rt)).toMatchObject({ fan: { jobs: 0 }, sent: { due: 0 } });
  expect(calls).toEqual(['jobs', 'due']);
});

it('runs the alerts, weekly and event jobs through the engine', async () => {
  const { rt } = makeRuntime();
  expect(await alertsJob(rt)).toEqual({ events: 0, started: 0, failed: 0 });
  expect(await weeklyJob(rt)).toEqual([]);
  expect(await notificationsConsumer('orgA', 'missing', rt)).toBe('ignored');
});

it('serves a feed and logs the path with the token hidden', async () => {
  const { rt, logs } = makeRuntime();
  const { url } = await calendarRotateToken('tW', rt);
  const path = url.replace('https://app.test', '');
  const out = await icsRequest(path, rt);
  expect(out.status).toBe(200);
  expect(out.headers['Cache-Control']).toBe('no-store');
  expect(JSON.stringify(logs)).not.toContain(path.split('/')[2] as string);
  expect(logs).toEqual([['feed request', { path: '/ics/[redacted]' }]]);
  expect((await icsRequest('/other/x', rt)).status).toBe(404);
});

const TOKEN = 'device-token-for-worker-a-0001';

it('lets a signed-in person register and unregister only their own device', async () => {
  const { rt, docs } = makeRuntime();
  expect(await devicesRegister('tW', { token: TOKEN }, rt)).toEqual({ devices: 1 });
  expect(docs.get('orgs/orgA/people/workerA/devices/d1')).toMatchObject({ token: TOKEN });
  expect(await devicesUnregister('tW', { token: TOKEN }, rt)).toEqual({ devices: 0 });
  expect(docs.has('orgs/orgA/people/workerA/devices/d1')).toBe(false);
  expect(await code(devicesRegister(undefined, { token: TOKEN }, rt))).toBe('permission-denied');
  expect(await code(devicesRegister('tW', { token: 'bad' }, rt))).toBe('invalid-argument');
  expect(await code(devicesUnregister('nope', { token: TOKEN }, rt))).toBe('permission-denied');
});

it('sweeps expired device records daily and logs only a count', async () => {
  expect(DEVICE_CLEANUP_SCHEDULE).toBe('every 24 hours');
  const { rt, docs, logs } = makeRuntime({
    devices: {
      listExpired: () => Promise.resolve([{ orgId: 'orgA', pid: 'workerA', slot: 'd1' }]),
    },
  });
  docs.set('orgs/orgA/people/workerA/devices/d1', {
    token: TOKEN,
    expiresAt: '2000-01-01T00:00:00.000Z',
  });
  expect(await deviceCleanupJob(rt)).toEqual({ devices: 1, outbox: 0 });
  expect(docs.size).toBe(0);
  expect(logs).toEqual([
    ['device cleanup', { removed: 1 }],
    ['outbox cleanup', { removed: 0 }],
  ]);
  expect(JSON.stringify(logs)).not.toContain(TOKEN);
});

it('[R-NOT-027] the sender still runs when the fan-out fails, and the failure is reported afterwards', async () => {
  const { rt, logs } = makeRuntime({
    jobs: { listOpen: () => Promise.reject(new Error('index down')) },
    index: { listDue: () => Promise.resolve([]) },
  });
  await expect(senderJob(rt)).rejects.toThrow('index down');
  expect(logs.map(([m]) => m)).toEqual(['ops alert: fan-out run failed']);
  const other = makeRuntime({ index: { listDue: () => Promise.reject(new Error('down')) } });
  await expect(senderJob(other.rt)).rejects.toThrow('down');
  expect(other.logs.map(([m]) => m)).toEqual(['ops alert: sender run failed']);
});

it('[R-ACC-038] in the records-only 30 days no device, feed link or preference can change', async () => {
  const { rt, identity, docs } = makeRuntime();
  const path = 'orgs/orgA/units/u1/memberships/workerA';
  const m = identity.docs.get(path) as { workerAccess: object };
  identity.put(path, {
    ...m,
    workerAccess: {
      ...m.workerAccess,
      endsAt: new Date(Date.parse('2026-01-05T10:00:00.000Z') - 10 * 86_400_000).toISOString(),
    },
  });
  expect(await code(prefsUpdate('tW', PREFS, rt))).toBe('permission-denied');
  expect(await code(devicesRegister('tW', { token: 'x'.repeat(40) }, rt))).toBe(
    'permission-denied',
  );
  expect(await code(calendarRotateToken('tW', rt))).toBe('permission-denied');
  expect([...docs.keys()].filter((k) => k.includes('/calendarFeeds/'))).toHaveLength(0);
});
