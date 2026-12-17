import { createClock } from './api/clock';
import { createHttpTransport } from './api/transport';
import { noPush } from './app/device';
import { createUnconfiguredAuth } from './auth/unconfigured-auth';
import type { Deps } from './bootstrap';

/** The real wiring: VITE_FUNCTIONS_URL for the callables, VITE_UNIVERSITY_NAME for the notices. */
export function createHttpDeps(): Deps {
  const auth = createUnconfiguredAuth();
  const clock = createClock();
  const baseUrl = String(import.meta.env['VITE_FUNCTIONS_URL'] ?? '');
  const universityName = String(import.meta.env['VITE_UNIVERSITY_NAME'] ?? '');
  return {
    auth,
    transport: createHttpTransport({
      baseUrl,
      getToken: () => auth.token(),
      onServerTime: clock.sync,
    }),
    push: noPush,
    org: { universityName },
    now: clock.now,
  };
}
