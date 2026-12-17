import { createClock } from './api/clock';
import { createHttpTransport } from './api/http/transport';
import { noPush } from './app/device';
import { createUnconfiguredAuth } from './auth/unconfigured-auth';
import type { Deps } from './bootstrap';

/**
 * The real wiring. Callables are reached same-origin at `/api/<id>` (Hosting rewrites, no CORS,
 * `Date` readable); `VITE_FUNCTIONS_URL` points a dev build at another origin.
 */
export function createHttpDeps(): Deps {
  const auth = createUnconfiguredAuth();
  const clock = createClock();
  const baseUrl = String(import.meta.env['VITE_FUNCTIONS_URL'] ?? '') || '/api';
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
