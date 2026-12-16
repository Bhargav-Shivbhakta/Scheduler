export type AuditErrorCode =
  'INVALID_INPUT' | 'PERMISSION_DENIED' | 'ALREADY_EXISTS' | 'NOT_SUPPORTED_YET';

/** Typed error; the message is a plain sentence and never contains entry contents. */
export class AuditError extends Error {
  readonly code: AuditErrorCode;

  constructor(code: AuditErrorCode, message: string) {
    super(message);
    this.name = 'AuditError';
    this.code = code;
  }
}

export function invalidInput(message: string): AuditError {
  return new AuditError('INVALID_INPUT', message);
}

export function permissionDenied(message = 'You do not have access to this.'): AuditError {
  return new AuditError('PERMISSION_DENIED', message);
}

export function alreadyExists(message: string): AuditError {
  return new AuditError('ALREADY_EXISTS', message);
}

export function notSupportedYet(message: string): AuditError {
  return new AuditError('NOT_SUPPORTED_YET', message);
}

export function isAuditError(value: unknown): value is AuditError {
  return value instanceof AuditError;
}
