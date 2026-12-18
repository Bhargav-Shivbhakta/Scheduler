import type { HostCallableName } from '../types';
import * as att from './host-attendance';
import * as ev from './host-events';
import type { HostState } from './host-state';
import * as walk from './host-walkin';

/** One handler per host callable, all answering from the server clock `now`. */
export function makeHostHandlers(
  h: HostState,
  now: () => number,
): Record<HostCallableName, (input: never) => unknown> {
  return {
    'events.listHosted': (i: never) => ev.listHosted(h, i, now()),
    'offerings.listHosted': () => ev.offerings(h),
    'locations.list': (i: never) => ev.locations(h, i),
    'events.create': (i: never) => ev.create(h, i, now()),
    'events.update': (i: never) => ev.update(h, i, now()),
    'events.cancel': (i: never) => ev.cancel(h, i, now()),
    'slots.hostSlots': (i: never) => ev.hostSlots(h, i),
    'attendance.window': (i: never) => att.windowRead(h, i, now()),
    'attendance.hostView': (i: never) => att.hostView(h, i, now()),
    'attendance.code': (i: never) => att.code(h, i, now()),
    'attendance.extend': (i: never) => att.extend(h, i, now()),
    'attendance.confirm': (i: never) => att.confirm(h, i, now()),
    'attendance.unconfirm': (i: never) => att.unconfirm(h, i, now()),
    'attendance.walkInCandidates': (i: never) => walk.search(h, i, now()),
    'attendance.requestSubstitute': (i: never) => walk.request(h, i, now()),
    'attendance.confirmNotRun': (i: never) => walk.confirmNotRun(h, i, now()),
  };
}
