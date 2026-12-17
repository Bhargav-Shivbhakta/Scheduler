import type { EligibilityReason } from '../rules';

/** Every typed refusal Booking can give. API codes follow the design pack error table. */
export type BookingErrorCode =
  | 'INVALID_INPUT'
  | 'RECORD_INVALID'
  | 'BOOKING_RECORD_MISSING'
  | 'SLOT_TAKEN'
  | 'NOT_ELIGIBLE'
  | 'EVENT_NOT_LOCKED'
  | 'EVENT_STARTED'
  | 'EVENT_CHANGING'
  | 'HOUR_CAP_HARD'
  | 'NEEDS_OVER_CAP_REQUEST'
  | 'HOLD_NOT_ALLOWED'
  | 'SLOT_STATE'
  | 'BUSY_RETRY'
  | 'RATE_LIMITED';

/** A refusal reason from Rules (`NOT_ELIGIBLE`) or from `checkHold` (`HOLD_NOT_ALLOWED`). */
export type BookingReason = EligibilityReason | 'NO_PENDING_SURVEY' | 'OUTSIDE_WINDOW' | string;

/** Typed error; the message is a plain sentence and never contains record contents. */
export class BookingError extends Error {
  readonly code: BookingErrorCode;
  readonly reason: string | undefined;

  constructor(code: BookingErrorCode, message: string, reason?: string) {
    super(message);
    this.name = 'BookingError';
    this.code = code;
    this.reason = reason;
  }
}

export const invalidInput = (message: string): BookingError =>
  new BookingError('INVALID_INPUT', message);
export const recordInvalid = (what: string): BookingError =>
  new BookingError('RECORD_INVALID', `The stored ${what} record is not valid.`);

export function isBookingError(value: unknown): value is BookingError {
  return value instanceof BookingError;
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
