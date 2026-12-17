/** Every typed refusal Reporting gives. `NOT_AUTHORIZED` comes from Identity. */
export type ReportingErrorCode = 'INVALID_INPUT' | 'RECORD_INVALID' | 'TOO_LARGE' | 'STORE_FAILED';

/** Typed error; the message is a plain sentence and never holds a name, a record or a URL. */
export class ReportingError extends Error {
  readonly code: ReportingErrorCode;

  constructor(code: ReportingErrorCode, message: string) {
    super(message);
    this.name = 'ReportingError';
    this.code = code;
  }
}

export const invalidInput = (message: string): ReportingError =>
  new ReportingError('INVALID_INPUT', message);
export const recordInvalid = (what: string): ReportingError =>
  new ReportingError('RECORD_INVALID', `The stored ${what} record is not valid.`);
export const tooLarge = (what: string): ReportingError =>
  new ReportingError(
    'TOO_LARGE',
    `This ${what} is too large to show at once. Choose a shorter range.`,
  );

export function isReportingError(value: unknown): value is ReportingError {
  return value instanceof ReportingError;
}
