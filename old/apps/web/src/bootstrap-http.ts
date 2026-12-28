import { createClock } from './api/clock';
import { createHttpTransport } from './api/http/transport';
import { noPush } from './app/device';
import { createAuthSeam } from './auth/seam';
import type { Deps } from './bootstrap';

/**
 * The real wiring. Callables are reached same-origin at `/api/<id>` (Hosting rewrites, no CORS,
 * `Date` readable); `VITE_FUNCTIONS_URL` points a dev build at another origin.
 */
export function createHttpDeps(): Deps {
  const { auth, appCheck } = createAuthSeam();
  const clock = createClock();
  const baseUrl = String(import.meta.env['VITE_FUNCTIONS_URL'] ?? '') || '/api';
  const universityName = String(import.meta.env['VITE_UNIVERSITY_NAME'] ?? '');
  return {
    auth,
    transport: createHttpTransport({
      baseUrl,
      getToken: () => auth.token(),
      getAppCheckToken: appCheck,
      onServerTime: clock.sync,
    }),
    push: noPush,
    org: { universityName },
    now: clock.now,
  };
}
