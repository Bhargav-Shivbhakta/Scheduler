import {
  DAY_MS,
  HOST_PREFIX,
  HOUR_MS,
  ISAS,
  MIN,
  hostLocations,
  hostOfferings,
  type AssigneeRec,
  type HostRec,
  type HostState,
} from './host-state';
import type { Role } from '../types';

const rec = (personId: string, status: AssigneeRec['status'] = 'assigned'): AssigneeRec => ({
  personId,
  status,
  method: 'none',
  afterStart: false,
  undone: false,
});

function event(id: string, title: string, startsAt: number, who: string[], needed = 3): HostRec {
  const course = title.split(', ').pop() ?? title;
  return {
    eventPath: `${HOST_PREFIX}${id}`,
    offeringPath: `orgs/o1/units/u1/offerings/${course === 'CS 210' ? 'cs210' : 'cs150'}`,
    title,
    courseCode: course,
    kind: 'midterm',
    unitId: 'u1',
    startsAt,
    endsAt: startsAt + 2 * HOUR_MS,
    locationIds: ['loc1'],
    inPerson: true,
    extraIsas: 0,
    needed,
    version: 1,
    cancelled: false,
    extended: false,
    notHere: [],
    substitutions: {},
    assignees: who.map((w) => rec(w)),
  };
}

/** Events sit relative to the server clock, so "check-in open now" is always true in a test. */
export function hostEvents(now: number, scenarios: readonly string[]): HostRec[] {
  if (scenarios.includes('hostEmpty')) return [];
  const list = [
    event('h1', 'Midterm 1, CS 150', now + 10 * MIN, ['p-ava', 'p-ben', 'p-cam']),
    event('h2', 'Midterm, CS 210', now + 10 * DAY_MS, ['p-dev', 'p-eli']),
    event('h3', 'Quiz 2, CS 150', now + 3 * DAY_MS, ['p-fay', 'p-gus']),
    event('h4', 'Final, CS 150', now + 40 * DAY_MS, []),
  ];
  if (scenarios.includes('hostNotRun'))
    list.push(event('h5', 'Midterm 2, CS 210', now - 40 * MIN, ['p-dev', 'p-eli']));
  if (scenarios.includes('hostSoon'))
    list.push(event('h6', 'Midterm 3, CS 150', now + 40 * MIN, ['p-jo', 'p-fay']));
  if (scenarios.includes('hostCancelled')) {
    const gone = event('h7', 'Quiz 1, CS 210', now + 5 * DAY_MS, ['p-ava']);
    list.push({ ...gone, cancelled: true });
  }
  if (scenarios.includes('hostCoHost')) {
    const first = list[0];
    const ava = first?.assignees[0];
    if (ava)
      Object.assign(ava, {
        status: 'checked_in',
        method: 'host',
        confirmedBy: 'p-host2',
        confirmedAt: now - 2_000,
        at: new Date(now - 2_000).toISOString(),
        before: 'assigned',
      });
  }
  return list;
}

export function hostState(
  now: number,
  scenarios: readonly string[],
  roles: readonly Role[],
  trial: boolean,
): HostState {
  return {
    roles,
    trial,
    people: [...ISAS],
    events: hostEvents(now, scenarios),
    offerings: scenarios.includes('hostNoOfferings') ? [] : hostOfferings(),
    locations: hostLocations(),
    disclosures: [],
    audit: [],
    coordinatorNotices: [],
    searches: {},
    codeCalls: {},
    nextId: 100,
  };
}
