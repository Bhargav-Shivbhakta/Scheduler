export type IdentityErrorCode =
  'NOT_AUTHORIZED' | 'INVALID_INPUT' | 'SESSION_EXPIRED' | 'MFA_REQUIRED' | 'TRIAL_NOTICE_REQUIRED';

/** Typed error; the message is a plain sentence and never contains tokens or secrets. */
export class IdentityError extends Error {
  readonly code: IdentityErrorCode;

  constructor(code: IdentityErrorCode, message: string) {
    super(message);
    this.name = 'IdentityError';
    this.code = code;
  }
}

export function notAuthorized(message = 'You do not have access to this.'): IdentityError {
  return new IdentityError('NOT_AUTHORIZED', message);
}

export function invalidInput(message: string): IdentityError {
  return new IdentityError('INVALID_INPUT', message);
}

export function isIdentityError(value: unknown): value is IdentityError {
  return value instanceof IdentityError;
}

export function sessionExpired(): IdentityError {
  return new IdentityError('SESSION_EXPIRED', 'Your session has ended. Please sign in again.');
}

export function mfaRequired(): IdentityError {
  return new IdentityError('MFA_REQUIRED', 'Sign in with a second factor to use admin features.');
}

export function trialNoticeRequired(): IdentityError {
  return new IdentityError(
    'TRIAL_NOTICE_REQUIRED',
    'Please read and agree to the trial notice first.',
  );
}
