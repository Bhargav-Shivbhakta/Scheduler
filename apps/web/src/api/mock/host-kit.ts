import type { CallableName, Input, Output } from '../types';
import { createMockServer, type MockConfig, type MockServer } from './server';

/** A host test world: generated people only, a clock the test moves, and typed calls. */
export const T0 = Date.parse('2026-12-16T18:00:00Z');
export const E1 = 'orgs/o1/units/u1/events/h1';
export const E2 = 'orgs/o1/units/u1/events/h2';
export const E3 = 'orgs/o1/units/u1/events/h3';

export interface World {
  readonly server: MockServer;
  readonly at: (ms: number) => void;
  readonly now: () => number;
  readonly call: <K extends CallableName>(name: K, input: Input<K>) => Promise<Output<K>>;
  readonly code: (name: CallableName, input: unknown) => Promise<string>;
}

export function world(config: MockConfig = {}): World {
  let t = T0;
  const server = createMockServer({ now: () => t, roles: ['host'], ...config });
  return {
    server,
    at: (ms) => {
      t = ms;
    },
    now: () => t,
    call: (name, input) => server.call(name, input) as never,
    code: (name, input) =>
      server.call(name, input).then(
        () => 'OK',
        (e: { code?: string }) => e.code ?? 'UNKNOWN',
      ),
  };
}
