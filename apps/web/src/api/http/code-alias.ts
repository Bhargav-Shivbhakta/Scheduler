/**
 * The server's typed code for a refusal, where the screens know it under another name.
 * `STALE_VERSION` is the over-20 decision seen on an old version; `ALLOCATION_TOO_LOW` is an
 * approval that would lower grading below zero for this department (R-HRS-050).
 */
export const CODE_ALIAS: Readonly<Record<string, string>> = {
  STALE_VERSION: 'VERSION_CONFLICT',
  ALLOCATION_TOO_LOW: 'OVER_CAP_NOT_APPROVABLE',
};

/** Codes the server may send that the screens show with the one generic sentence (UNKNOWN). */
export const GENERIC_CODES: readonly string[] = [
  'RECORD_INVALID',
  'MFA_REQUIRED',
  'STORE_FAILED',
  'STORE_DOWN',
  'STORAGE_DOWN',
  'NO_FILE',
  'INVALID_PATH',
  'INVALID_LIMIT',
  'ALREADY_EXISTS',
  'PERMISSION_DENIED',
  'OBJECT_HELD',
  'TOO_MANY_OBJECTS',
  'BAD_COUNT',
  'BAD_EMAIL',
  'BAD_NAME',
  'BAD_TIME',
  'DUPLICATE_KEY',
  'ENROLLMENT_UNANSWERED',
  'REQUEST_ALREADY_MADE',
];
