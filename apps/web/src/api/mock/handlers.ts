import type { WorkerCallableName } from '../types';
import { hoursMine } from './hours';
import * as other from './other';
import * as slots from './slots';
import * as trial from './trial';
import type { MockState } from './state';

/** One handler per documented callable. */
export function makeHandlers(
  state: MockState,
  clock: () => number,
): Record<WorkerCallableName, (input: never) => unknown> {
  const all = base(state, clock);
  const guarded = {} as Record<WorkerCallableName, (input: never) => unknown>;
  for (const name of Object.keys(all) as WorkerCallableName[]) {
    guarded[name] = (i: never) => {
      trial.trialGuard(state, name);
      return all[name](i);
    };
  }
  return guarded;
}

function base(
  state: MockState,
  clock: () => number,
): Record<WorkerCallableName, (input: never) => unknown> {
  return {
    'trial.acknowledge': (i: never) => trial.acknowledge(state, i),
    'trialAdmin.list': () => trial.list(state, clock()),
    'trialAdmin.add': (i: never) => trial.add(state, i, clock()),
    'trialAdmin.remove': (i: never) => trial.remove(state, i),
    'trialAdmin.setRoles': () => ({ changed: true }),
    'trialAdmin.setGateDate': (i: never) => ({ item: (i as { item: string }).item }),
    'slots.listOpen': () => slots.listOpen(state),
    'slots.listMine': () => ({ slots: state.mine, outcomes: state.outcomes }),
    'slots.resolveMove': (i: never) => slots.resolveMove(state, i),
    'attendance.contest': (i: never) => other.contest(state, i, clock()),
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
}
