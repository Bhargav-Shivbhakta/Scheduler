/** Every typed refusal the health engine gives. `NOT_AUTHORIZED` comes from Identity. */
export type HealthErrorCode = 'INVALID_INPUT' | 'RECORD_INVALID' | 'NOT_AUTHORIZED';

/** Typed error; the message is a plain sentence and never holds a name, a record or a URL. */
export class HealthError extends Error {
  readonly code: HealthErrorCode;

  constructor(code: HealthErrorCode, message: string) {
    super(message);
    this.name = 'HealthError';
    this.code = code;
  }
}

export const invalidInput = (message: string): HealthError =>
  new HealthError('INVALID_INPUT', message);
export const recordInvalid = (what: string): HealthError =>
  new HealthError('RECORD_INVALID', `The stored ${what} record is not valid.`);
export const notAuthorized = (): HealthError =>
  new HealthError('NOT_AUTHORIZED', 'You are not allowed to do this.');

export function isHealthError(value: unknown): value is HealthError {
  return value instanceof HealthError;
}
