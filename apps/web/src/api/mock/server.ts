import { ApiError } from '../errors';
import type { Transport } from '../transport';
import type { CallableName } from '../types';
import { failureError, parseFailure, takeFailure, type Failure } from './failures';
import { makeHandlers } from './handlers';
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

  const handlers = makeHandlers(state, clock);

  return {
    state,
    failNext(name, code, times = 1, reason) {
      const base = { name, code, remaining: times };
      failures.push(reason === undefined ? base : { ...base, reason });
    },
    async call(name, input) {
      const hit = takeFailure(failures, name);
      if (hit !== undefined) throw failureError(hit, state, clock());
      const handler = handlers[name] as ((i: unknown) => unknown) | undefined;
      if (handler === undefined) throw new ApiError('INVALID_INPUT');
      return structuredClone(handler(input as never));
    },
  };
}
