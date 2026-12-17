export type IdentityErrorCode =
  | 'NOT_AUTHORIZED'
  | 'INVALID_INPUT'
  | 'SESSION_EXPIRED'
  | 'MFA_REQUIRED'
  | 'RECORD_INVALID'
  | 'ACCESS_END_UNSET'
  | 'EMAIL_DOMAIN_NOT_ALLOWED'
  | 'ALREADY_A_WORKER'
  | 'DATE_OUT_OF_RANGE'
  | 'END_AFTER_TERM'
  | 'RATE_LIMITED'
  | 'VERSION_CONFLICT'
  | 'TRIAL_NOTICE_REQUIRED';

/** Typed error; the message is a plain sentence and never contains tokens or secrets. */
export class IdentityError extends Error {
  readonly code: IdentityErrorCode;
  /** Dates the caller may be shown with the error (a version conflict shows the current dates). */
  readonly details: Readonly<Record<string, string | number>> | undefined;

  constructor(
    code: IdentityErrorCode,
    message: string,
    details?: Readonly<Record<string, string | number>>,
  ) {
    super(message);
    this.name = 'IdentityError';
    this.code = code;
    this.details = details;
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

export function recordInvalid(what: string): IdentityError {
  return new IdentityError('RECORD_INVALID', `The stored ${what} record is not valid.`);
}

/** A typed access error; the sentence is the fixed one of Legal review 6.2, shown by the app. */
export function accessError(
  code: Exclude<IdentityErrorCode, 'NOT_AUTHORIZED' | 'INVALID_INPUT'>,
  message: string,
  details?: Readonly<Record<string, string | number>>,
): IdentityError {
  return new IdentityError(code, message, details);
}
