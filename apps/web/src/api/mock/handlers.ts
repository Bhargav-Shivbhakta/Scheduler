import type { CallableName, Contracts } from '../types';
import { hoursMine } from './hours';
import * as other from './other';
import * as slots from './slots';
import { adminHandlers } from './admin';
import type { MockState } from './state';

/** One handler per documented callable. */
export function makeHandlers(
  state: MockState,
  clock: () => number,
): Record<CallableName, (input: never) => unknown> {
  // The admin handlers cover the callables the worker table lacks, and the type check below proves it.
  const worker: Record<keyof Contracts, (input: never) => unknown> = {
    'slots.listOpen': () => slots.listOpen(state),
    'slots.listMine': () => ({ slots: state.mine, outcomes: state.outcomes }),
    'slots.resolveMove': (i: never) => slots.resolveMove(state, i),
    'attendance.contest': (i: never) => other.contest(state, i),
    'slots.claim': (i: never) => slots.claim(state, i, clock()),
    'slots.drop': (i: never) => slots.drop(state, i, clock()),
    'slots.hold': (i: never) => slots.hold(state, i, clock()),
    'busy.list': () => ({ blocks: state.busy }),
    'busy.add': (i: never) => other.busyAdd(state, i, clock()),
    'busy.remove': (i: never) => other.busyRemove(state, i),
    'attendance.checkIn': (i: never) => other.checkIn(state, i, clock()),
    'hours.mine': (i: never) => hoursMine(state, i, clock()),
    'prefs.get': () => other.prefsOut(state),
    'prefs.update': (i: never) => other.prefsUpdate(state, i),
    'calendar.rotateToken': () => other.rotateToken(state),
    'devices.register': (i: never) => other.registerDevice(state, i),
    'devices.unregister': (i: never) => other.unregisterDevice(state, i),
    'notices.change': (i: never) => other.changeNotice(state, i),
    'reports.myRecords': () => other.myRecords(),
    'enrolment.confirm': (i: never) => other.enrolmentConfirm(state, i),
    'enrolment.status': (i: never) => other.enrolmentStatus(state, i),
    'calendar.revoke': () => {
      state.calendarActive = false;
      return { revoked: true };
    },
  };
  return { ...worker, ...adminHandlers(state, clock) } as Record<
    CallableName,
    (input: never) => unknown
  >;
}
