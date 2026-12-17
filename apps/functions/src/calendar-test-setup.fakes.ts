import { calendarCallableCode } from './calendar-handlers';
import { CalendarMemoryRuntime } from './calendar-runtime.fakes';
import { seedRuntime } from './memory-runtime.fakes';

export const POLICY = {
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
  checkInWindow: 30,
  lateDropHours: 24,
};
export const AT = Date.parse('2026-01-05T10:00:00.000Z');
export const AUTH_TIME = AT / 1000 - 60;
export const UNIT = 'orgs/orgA/units/u1';
export const OFFERING = `${UNIT}/offerings/off1`;
export const iso = (days: number) => new Date(AT + days * 86_400_000).toISOString();
export const input = (days: number) => ({
  offeringPath: OFFERING,
  kind: 'midterm',
  startsAt: iso(days),
  endsAt: new Date(AT + days * 86_400_000 + 3_600_000).toISOString(),
  locationIds: ['room1'],
  inPerson: true,
  extraSlots: 0,
});

function addPerson(rt: CalendarMemoryRuntime, pid: string, roles: string[], token: string) {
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
    orgId: 'orgA',
    personId: pid,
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

/** A seeded runtime: a host, a unit admin, a host who is also an admin, a worker, one offering. */
export function makeRuntime(): CalendarMemoryRuntime {
  const rt = new CalendarMemoryRuntime();
  seedRuntime(rt);
  addPerson(rt, 'hostA', ['host'], 'tH');
  addPerson(rt, 'uadminA', ['unit_admin'], 'tU');
  addPerson(rt, 'bothA', ['host', 'unit_admin'], 'tB');
  rt.put('orgs/orgA/locations/room1', { name: 'r' });
  rt.put('orgs/orgA/public/profile', { name: 'A', timezone: 'America/Los_Angeles' });
  rt.put(`${UNIT}/policies/current`, POLICY);
  rt.put(OFFERING, {
    hostIds: ['hostA', 'bothA'],
    pattern: [],
    locationId: 'room1',
    enrollment: 40,
  });
  return rt;
}

export const code = async (p: Promise<unknown>) => {
  try {
    await p;
  } catch (e) {
    return calendarCallableCode(e).code;
  }
  return 'ok';
};
