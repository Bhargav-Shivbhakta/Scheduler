import { createFirebaseAuth } from './firebase-auth';
import { readFirebaseConfig } from './firebase-config';
import type { AuthPort } from './session';
import { createUnconfiguredAuth } from './unconfigured-auth';

/** Gives the server the device's App Check token; `undefined` while there is none. */
export type AppCheckProvider = () => Promise<string | undefined>;

/** The one place the sign-in and App Check meet the transport (H1). */
export interface AuthSeam {
  readonly auth: AuthPort;
  readonly appCheck: AppCheckProvider;
}

/**
 * The seam of a real (`VITE_API_MODE=http`) build: Firebase Auth and App Check when the build has
 * its Firebase settings, and otherwise the stand-in that signs nobody in. The release gate fails
 * any build that still holds the stand-in (T-80), so a build missing a setting cannot be released.
 * The settings are read as literal `import.meta.env` names so the bundler removes the unused side.
 */
export function createAuthSeam(): AuthSeam {
  const config = readFirebaseConfig(import.meta.env);
  if (config === undefined) {
    return { auth: createUnconfiguredAuth(), appCheck: () => Promise.resolve(undefined) };
  }
  return createFirebaseAuth(config);
}
