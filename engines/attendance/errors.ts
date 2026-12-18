/** Every typed refusal Attendance gives. `NOT_AUTHORIZED` comes from Identity. */
export type AttendanceErrorCode =
  | 'INVALID_INPUT'
  | 'RECORD_INVALID'
  | 'CODE_INVALID'
  | 'RATE_LIMITED'
  | 'NOT_ASSIGNED'
  | 'ALREADY_CHECKED_IN'
  | 'WINDOW_CLOSED'
  | 'NOT_CONTESTABLE'
  | 'ALREADY_DECIDED'
  | 'CORRECTION_DECIDED'
  | 'DECIDER_UNKNOWN'
  | 'KEY_INVALID'
  | 'BUSY_RETRY'
  | 'CHECKIN_NOT_OPEN'
  | 'CHECKIN_CLOSED'
  | 'ALREADY_EXTENDED'
  | 'EXTENSION_NOT_POSSIBLE'
  | 'UNDO_EXPIRED'
  | 'WALKIN_NOT_ELIGIBLE'
  | 'ENROLMENT_CONFIRMATION_REQUIRED'
  | 'SUBSTITUTION_EXISTS';

/** Typed error; the message is a plain sentence and never contains a code, a key or a record. */
export class AttendanceError extends Error {
  readonly code: AttendanceErrorCode;
  /** Times the caller needs to answer (the window of an `ALREADY_EXTENDED`); never a person. */
  readonly details: Readonly<Record<string, string | number | boolean>> | undefined;

  constructor(
    code: AttendanceErrorCode,
    message: string,
    details?: Readonly<Record<string, string | number | boolean>>,
  ) {
    super(message);
    this.name = 'AttendanceError';
    this.code = code;
    this.details = details;
  }
}

export const invalidInput = (message: string): AttendanceError =>
  new AttendanceError('INVALID_INPUT', message);
export const recordInvalid = (what: string): AttendanceError =>
  new AttendanceError('RECORD_INVALID', `The stored ${what} record is not valid.`);
export const codeInvalid = (): AttendanceError =>
  new AttendanceError('CODE_INVALID', 'This code is wrong or has expired.');

export function isAttendanceError(value: unknown): value is AttendanceError {
  return value instanceof AttendanceError;
}
