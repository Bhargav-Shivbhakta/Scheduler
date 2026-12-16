export type CalendarErrorCode =
  | 'INVALID_INPUT'
  | 'VERSION_CONFLICT'
  | 'EVENT_LOCKED'
  | 'EVENT_CHANGING'
  | 'EVENT_NOT_LOCKED'
  | 'EVENT_STARTED';

/** Typed error; the message is a plain sentence and never contains record contents. */
export class CalendarError extends Error {
  readonly code: CalendarErrorCode;

  constructor(code: CalendarErrorCode, message: string) {
    super(message);
    this.name = 'CalendarError';
    this.code = code;
  }
}

export function invalidInput(message: string): CalendarError {
  return new CalendarError('INVALID_INPUT', message);
}

export function isCalendarError(value: unknown): value is CalendarError {
  return value instanceof CalendarError;
}

/** Runs a Rules call and turns its typed error into this engine's INVALID_INPUT. */
export function viaRules<T>(call: () => T): T {
  try {
    return call();
  } catch (error) {
    if (error instanceof Error && error.name === 'RulesError') throw invalidInput(error.message);
    throw error;
  }
}
