import { SignInError, type AuthPort } from './session';

/**
 * The sign-in of a production build until the Firebase Auth adapter exists (TODO(T2-012)): it
 * never signs anyone in, so no mock account can ever reach a real build.
 */
export function createUnconfiguredAuth(): AuthPort {
  return {
    current: () => null,
    signIn: () => Promise.reject(new SignInError('FAILED')),
    signOut: () => undefined,
    touch: () => undefined,
    token: () => Promise.reject(new SignInError('FAILED')),
  };
}
