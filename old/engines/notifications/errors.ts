export type NotificationsErrorCode =
  'INVALID_INPUT' | 'NOT_AUTHORIZED' | 'RECORD_INVALID' | 'CONFLICT' | 'NOT_FOUND';

/** Typed error; the message is a plain sentence and never contains addresses, tokens or names. */
export class NotificationsError extends Error {
  readonly code: NotificationsErrorCode;

  constructor(code: NotificationsErrorCode, message: string) {
    super(message);
    this.name = 'NotificationsError';
    this.code = code;
  }
}

export const invalidInput = (message: string): NotificationsError =>
  new NotificationsError('INVALID_INPUT', message);
export const recordInvalid = (message: string): NotificationsError =>
  new NotificationsError('RECORD_INVALID', message);

export function isNotificationsError(value: unknown): value is NotificationsError {
  return value instanceof NotificationsError;
}
