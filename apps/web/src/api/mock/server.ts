import { ApiError } from '../errors';
import type { Transport } from '../transport';
import type { CallableName } from '../types';
import { failureError, parseFailure, takeFailure, type Failure } from './failures';
import * as other from './other';
import * as slots from './slots';
import { initialState } from './seed';
import type { MockOptions, MockState } from './state';

export interface MockServer extends Transport {
  readonly state: MockState;
  /** Makes the next `times` calls of `name` fail with `code`. */
  failNext(name: CallableName, code: Failure['code'], times?: number, reason?: string): void;
}

export interface MockConfig extends MockOptions {
  readonly now?: () => number;
  /** Failure specs like `slots.claim:SLOT_TAKEN:1`. */
  readonly failures?: readonly string[];
}

/** An in-memory server that implements the documented contracts and every error code. */
export function createMockServer(config: MockConfig = {}): MockServer {
  const clock = config.now ?? Date.now;
  const state = initialState(clock(), config);
  const failures: Failure[] = (config.failures ?? []).flatMap((f) => parseFailure(f) ?? []);

  const handlers: Record<CallableName, (input: never) => unknown> = {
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
    'hours.mine': () => ({ ...state.hours, units: state.unitHours }),
    'prefs.get': () => other.prefsOut(state),
    'prefs.update': (i: never) => other.prefsUpdate(state, i),
    'calendar.rotateToken': () => other.rotateToken(state),
    'calendar.revoke': () => {
      state.calendarActive = false;
      return { revoked: true };
    },
  };

  return {
    state,
    failNext(name, code, times = 1, reason) {
      const base = { name, code, remaining: times };
      failures.push(reason === undefined ? base : { ...base, reason });
    },
    async call(name, input) {
      const hit = takeFailure(failures, name);
      if (hit !== undefined) throw failureError(hit, state);
      const handler = handlers[name] as ((i: unknown) => unknown) | undefined;
      if (handler === undefined) throw new ApiError('INVALID_INPUT');
      return structuredClone(handler(input as never));
    },
  };
}
