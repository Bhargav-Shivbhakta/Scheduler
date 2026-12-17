export type ImportErrorCode =
  | 'INVALID_INPUT'
  | 'AGREEMENT_REQUIRED'
  | 'DOMAINS_NOT_SET'
  | 'BAD_FILE'
  | 'FILE_TOO_LARGE'
  | 'TOO_MANY_ROWS'
  | 'TOO_MANY_ISSUES'
  | 'TERM_OVERLAP'
  | 'GRADING_DEFAULT_INVALID'
  | 'NOT_FOUND'
  | 'WRONG_STATE'
  | 'OPEN_ISSUES'
  | 'REMOVALS_NOT_CONFIRMED'
  | 'SECOND_CONFIRMATION_REQUIRED'
  | 'TOO_MANY_REMOVALS'
  | 'ATTESTATION_REQUIRED'
  | 'ADDITIONS_NOT_CONFIRMED'
  | 'ACCESS_END_UNSET';

/** A typed import failure; the message is a plain sentence and never carries file contents. */
export class ImportError extends Error {
  constructor(
    readonly code: ImportErrorCode,
    message: string,
  ) {
    super(message);
    this.name = 'ImportError';
  }
}

export const isImportError = (e: unknown): e is ImportError => e instanceof ImportError;

export const invalid = (message: string): ImportError => new ImportError('INVALID_INPUT', message);
