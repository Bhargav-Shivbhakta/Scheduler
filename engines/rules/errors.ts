export type RulesErrorCode = 'INVALID_INPUT';

/** Typed error; the message is a plain sentence. */
export class RulesError extends Error {
  readonly code: RulesErrorCode;

  constructor(code: RulesErrorCode, message: string) {
    super(message);
    this.name = 'RulesError';
    this.code = code;
  }
}

export function invalidInput(message: string): RulesError {
  return new RulesError('INVALID_INPUT', message);
}

export function isRulesError(value: unknown): value is RulesError {
  return value instanceof RulesError;
}
