import { SignInError, type SignInFailure } from './session';

const SERVER_CODES: readonly SignInFailure[] = [
  'NOT_ON_ROSTER',
  'WRONG_ACCOUNT',
  'ORG_INACTIVE',
  'LINK_EXPIRED',
  'RATE_LIMITED',
];

interface SdkError {
  readonly code?: unknown;
  readonly message?: unknown;
  readonly customData?: unknown;
}

const text = (e: SdkError): string => {
  const parts = [typeof e.message === 'string' ? e.message : ''];
  try {
    parts.push(JSON.stringify(e.customData ?? ''));
  } catch {
    // An unprintable detail adds nothing to look at.
  }
  return parts.join(' ');
};

/**
 * What a failed sign-in step means for the person (T2-017 §1 "Outcomes"). The blocking functions
 * refuse with a typed code that the SDK carries inside its message; the client keeps only the five
 * known codes. A used or old link and a wrong address have their own SDK codes. Anything else is
 * FAILED, and nothing of the error text is shown.
 */
// @rule R-SEC-064
export function failureOf(error: unknown): SignInFailure {
  if (error instanceof SignInError) return error.failure;
  const e = (typeof error === 'object' && error !== null ? error : {}) as SdkError;
  const code = typeof e.code === 'string' ? e.code : '';
  if (code === 'auth/invalid-action-code' || code === 'auth/expired-action-code')
    return 'LINK_EXPIRED';
  if (code === 'auth/invalid-email') return 'ADDRESS_MISMATCH';
  if (code === 'auth/too-many-requests') return 'RATE_LIMITED';
  const body = text(e);
  return SERVER_CODES.find((c) => new RegExp(`\\b${c}\\b`).test(body)) ?? 'FAILED';
}

/** Throws the typed error for any failed SDK call. */
export function refuse(error: unknown): never {
  throw new SignInError(failureOf(error));
}
