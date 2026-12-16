import { beforeEach, expect, it } from 'vitest';
import {
  LOCK_JOB_SCHEDULE,
  busyAdd,
  busyRemove,
  calendarCallableCode,
  eventsCancel,
  eventsCreate,
  eventsUpdate,
  lockDueEvents,
} from './calendar-handlers';
import { CalendarMemoryRuntime } from './calendar-runtime.fakes';
import { seedRuntime } from './memory-runtime.fakes';

const POLICY = {
  tiers: [
    { maxHeadcount: 30, slots: 1 },
    { maxHeadcount: 70, slots: 2 },
    { maxHeadcount: null, slots: 3 },
  ],
  weeklyClaimCap: 3,
  dailyShiftCap: 1,
  lockDays: 7,
  alertHours: [72, 48, 24],
  bufferMinutes: 15,
  roundToMinutes: 30,
  lateDropHours: 24,
};
const AT = Date.parse('2026-01-05T10:00:00.000Z');
const AUTH_TIME = AT / 1000 - 60;
const UNIT = 'orgs/orgA/units/u1';
const OFFERING = `${UNIT}/offerings/off1`;
const iso = (days: number) => new Date(AT + days * 86_400_000).toISOString();
const input = (days: number) => ({
  offeringPath: OFFERING,
  kind: 'midterm',
  startsAt: iso(days),
  endsAt: new Date(AT + days * 86_400_000 + 3_600_000).toISOString(),
  locationIds: ['room1'],
  inPerson: true,
  extraSlots: 0,
});

let rt: CalendarMemoryRuntime;
function addPerson(pid: string, roles: string[], token: string) {
  rt.put(`orgs/orgA/people/${pid}`, {
    emailLower: `${pid}@a.test`,
    displayName: pid,
    samlSubject: null,
    authUid: `uid-${pid}`,
    status: 'active',
    orgAdmin: false,
    tokensValidAfter: new Date('2026-01-01T00:00:00Z'),
    lastActiveAt: new Date(AT - 60_000),
    createdAt: iso(0),
    updatedAt: iso(0),
    updatedBy: 'seed',
  });
  rt.put(`${UNIT}/memberships/${pid}`, {
    roles,
    active: true,
    createdAt: iso(0),
    updatedAt: iso(0),
    updatedBy: 'seed',
  });
  rt.tokens.set(token, {
    uid: `uid-${pid}`,
    authTime: AUTH_TIME,
    orgId: 'orgA',
    pid,
    tenantId: 'tenant-a',
    secondFactor: 'totp',
  });
}

beforeEach(() => {
  rt = new CalendarMemoryRuntime();
  seedRuntime(rt);
  addPerson('hostA', ['host'], 'tH');
  addPerson('uadminA', ['unit_admin'], 'tU');
  addPerson('bothA', ['host', 'unit_admin'], 'tB');
  rt.put('orgs/orgA/locations/room1', { name: 'r' });
  rt.put('orgs/orgA/public/profile', { name: 'A', timezone: 'America/Los_Angeles' });
  rt.put(`${UNIT}/policies/current`, POLICY);
  rt.put(OFFERING, {
    hostIds: ['hostA', 'bothA'],
    pattern: [],
    locationId: 'room1',
    enrollment: 40,
  });
});

const code = async (p: Promise<unknown>) => {
  try {
    await p;
  } catch (e) {
    return calendarCallableCode(e).code;
  }
  return 'ok';
};
const eventPaths = () => [...rt.docs.keys()].filter((k) => k.includes('/events/'));

it('[R-EXM-001] a host posts, edits and cancels; audit entries are written with the change', async () => {
  const { path, event } = await eventsCreate('tH', input(20), rt);
  expect(event.status).toBe('scheduled');
  const edited = await eventsUpdate(
    'tH',
    { eventPath: path, patch: { kind: 'final' }, version: 1 },
    rt,
  );
  expect(edited.event.kind).toBe('final');
  await eventsCancel('tH', { eventPath: path, reason: 'other', version: 2 }, rt);
  expect(rt.docs.get(path)).toMatchObject({ status: 'cancelled' });
  expect([...rt.docs.keys()].filter((k) => k.includes('/audit/'))).toHaveLength(3);
});

it('[R-ACC-015] after the lock the host is refused and the unit admin changes the event', async () => {
  const { path } = await eventsCreate('tH', input(20), rt);
  rt.put(path, { ...rt.docs.get(path), lockAt: iso(-1) });
  rt.ports.due = [{ path }];
  await lockDueEvents(rt);
  expect(rt.docs.get(path)).toMatchObject({ status: 'locked', version: 2 });
  const patch = {
    startsAt: iso(4),
    endsAt: new Date(AT + 4 * 86_400_000 + 3_600_000).toISOString(),
  };
  expect(await code(eventsUpdate('tH', { eventPath: path, patch, version: 2 }, rt))).toBe(
    'failed-precondition',
  );
  const out = await eventsUpdate('tU', { eventPath: path, patch, version: 2 }, rt);
  expect(out.event.status).toBe('changing');
  expect(await code(eventsCancel('tU', { eventPath: path, reason: 'other', version: 3 }, rt))).toBe(
    'failed-precondition',
  );
});

it('maps engine errors to callable codes and refuses bad requests and strangers', async () => {
  const { path } = await eventsCreate('tH', input(20), rt);
  expect(
    await code(eventsUpdate('tH', { eventPath: path, patch: { kind: 'x' }, version: 9 }, rt)),
  ).toBe('aborted');
  expect(await code(eventsUpdate('tH', { eventPath: path, patch: {}, version: 1 }, rt))).toBe(
    'invalid-argument',
  );
  expect(await code(eventsUpdate('tH', { eventPath: path, patch: {}, extra: 1 }, rt))).toBe(
    'internal',
  );
  expect(await code(eventsCreate('tW', input(20), rt))).toBe('permission-denied');
  expect(await code(eventsCreate(undefined, input(20), rt))).toBe('permission-denied');
  expect(eventPaths()).toHaveLength(1);
});

const weekly = { kind: 'weekly', isoWeekday: 2, startMinute: 540, endMinute: 600 };
it('[R-CLM-023] a worker adds and removes a blocked time on their own calendar, with the warning', async () => {
  rt.ports.held = ['orgs/orgA/units/u1/events/e1/slots/s1'];
  const out = await busyAdd('tW', { pattern: weekly }, rt);
  expect(out.warning?.slotPaths).toHaveLength(1);
  expect(rt.docs.get(out.path)).toMatchObject({ source: 'self' });
  await busyRemove('tW', { id: out.id }, rt);
  expect(rt.docs.has(out.path)).toBe(false);
  expect(await code(busyAdd('tH', { pattern: weekly }, rt))).toBe('permission-denied');
  expect(await code(busyAdd('tW', { pattern: weekly, personPath: 'x' }, rt))).toBe('internal');
});

it('[R-EXM-004] runs every 5 minutes and locks each due event once; a repeat does nothing', async () => {
  expect(LOCK_JOB_SCHEDULE).toBe('every 5 minutes');
  const { path } = await eventsCreate('tH', input(20), rt);
  rt.ports.due = [{ path }, { path: `${UNIT}/events/missing` }];
  rt.put(path, { ...rt.docs.get(path), lockAt: iso(-1) });
  expect(await lockDueEvents(rt)).toEqual({ locked: 1, failed: 1 });
  expect(rt.docs.get(path)).toMatchObject({ status: 'locked' });
  expect(await lockDueEvents(rt)).toEqual({ locked: 0, failed: 1 });
  expect(rt.ports.calls.filter((c) => c.startsWith('open:'))).toHaveLength(1);
});

it('the callable picks the path from the lock state: an admin who hosts edits an unlocked event', async () => {
  const { path } = await eventsCreate('tB', input(20), rt);
  const edited = await eventsUpdate(
    'tB',
    { eventPath: path, patch: { kind: 'final' }, version: 1 },
    rt,
  );
  expect(edited.event).toMatchObject({ kind: 'final', status: 'scheduled' });
  rt.put(path, { ...rt.docs.get(path), lockAt: iso(-1) });
  rt.ports.due = [{ path }];
  await lockDueEvents(rt);
  const patch = {
    startsAt: iso(21),
    endsAt: new Date(AT + 21 * 86_400_000 + 3_600_000).toISOString(),
  };
  const moved = await eventsUpdate('tB', { eventPath: path, patch, version: 3 }, rt);
  expect(moved.event.status).toBe('changing');
  expect(
    await code(eventsUpdate('tU', { eventPath: path, patch: { kind: 'x' }, version: 3 }, rt)),
  ).toBe('failed-precondition');
});
