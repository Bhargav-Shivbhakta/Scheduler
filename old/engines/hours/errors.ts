export type HoursErrorCode =
  | 'INVALID_INPUT'
  | 'LEDGER_INVALID'
  | 'LEDGER_CONFLICT'
  | 'WORK_NOT_FOUND'
  | 'NOT_A_MEMBER'
  | 'MEMBERSHIP_INVALID'
  | 'SAME_TRANSACTION'
  | 'HOUR_CAP_SOFT'
  | 'WEEK_IN_PAST';

/** Typed error; the message is a plain sentence and never contains record contents. */
export class HoursError extends Error {
  readonly code: HoursErrorCode;

  constructor(code: HoursErrorCode, message: string) {
    super(message);
    this.name = 'HoursError';
    this.code = code;
  }
}

export const invalidInput = (message: string): HoursError =>
  new HoursError('INVALID_INPUT', message);
export const ledgerInvalid = (message: string): HoursError =>
  new HoursError('LEDGER_INVALID', message);

export function isHoursError(value: unknown): value is HoursError {
  return value instanceof HoursError;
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
