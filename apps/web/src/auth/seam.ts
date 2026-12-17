import type { AuthPort } from './session';
import { createUnconfiguredAuth } from './unconfigured-auth';

/** Gives the server the device's App Check token; `undefined` while there is none. */
export type AppCheckProvider = () => Promise<string | undefined>;

/** The one place the sign-in and App Check meet the transport (H1; T2-017 plugs in the real ones). */
export interface AuthSeam {
  readonly auth: AuthPort;
  readonly appCheck: AppCheckProvider;
}

/**
 * The seam as built today: a sign-in that never signs anyone in and no App Check token. The release
 * gate fails any `VITE_API_MODE=http` build that still uses it (T-80), so it cannot be released.
 */
export function createAuthSeam(): AuthSeam {
  return { auth: createUnconfiguredAuth(), appCheck: () => Promise.resolve(undefined) };
}
