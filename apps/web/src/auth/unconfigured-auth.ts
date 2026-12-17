import { SignInError, type AuthPort } from './session';

/** What a built file holds while the sign-in is still this stand-in (the gate looks for it). */
export const UNCONFIGURED_MARKER = 'scheduler-auth-unconfigured';

/**
 * The sign-in of a production build until the Firebase Auth adapter exists (TODO(T2-012)): it
 * never signs anyone in, so no mock account can ever reach a real build.
 */
export function createUnconfiguredAuth(): AuthPort {
  const port: AuthPort = {
    current: () => null,
    signIn: () => Promise.reject(new SignInError('FAILED')),
    signOut: () => undefined,
    touch: () => undefined,
    token: () => Promise.reject(new SignInError('FAILED')),
  };
  // The text stays in the built file, so the production gate can see this sign-in is still in use.
  return Object.assign(port, { unconfigured: UNCONFIGURED_MARKER });
}
