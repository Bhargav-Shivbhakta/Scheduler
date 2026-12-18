import { fmt, S } from '../copy';
import { formatHours } from '../time';
import { ERROR_CODES, type ErrorCode, type OpenExam, type OverCapNumbers } from './types';

export interface ErrorDetails {
  readonly reason?: string;
  readonly similar?: readonly OpenExam[];
  readonly retryAfterMs?: number;
  readonly overCap?: OverCapNumbers;
  /** The weekly limit, for HOUR_CAP_SOFT's sentence. */
  readonly limitMinutes?: number;
  /** END_AFTER_TERM: the latest allowed end date (P-68). */
  readonly latest?: string;
  /** VERSION_CONFLICT on access: the dates as they are now. */
  /** IMPORT_IN_PROGRESS: when the other import started. */
  readonly startedAt?: string;
  readonly currentStart?: string;
  /** TRIAL_GATE_INCOMPLETE: the checks still open, by key. */
  readonly missing?: readonly string[];
  readonly currentEnd?: string;
}

/** A typed API refusal. The message is a fixed plain sentence, never the raw code. */
export class ApiError extends Error {
  readonly code: ErrorCode;
  readonly details: ErrorDetails;

  constructor(code: ErrorCode, details: ErrorDetails = {}) {
    super(
      withWait(
        code,
        errorMessage(code, details.reason, details.limitMinutes),
        details.retryAfterMs,
      ),
    );
    this.name = 'ApiError';
    this.code = code;
    this.details = details;
  }
}

export const isApiError = (value: unknown): value is ApiError => value instanceof ApiError;

const isKnown = (code: string): code is ErrorCode =>
  (ERROR_CODES as readonly string[]).includes(code) || code === 'NETWORK' || code === 'UNKNOWN';

/** Maps a server code (and optional reason) to its worker-facing sentence. */
// @rule R-UX-011
export function errorMessage(code: string, reason?: string, limitMinutes?: number): string {
  const table = S.errors as unknown as Readonly<Record<string, string>>;
  const reasons: Readonly<Record<string, string>> = S.errors.reasons;
  if (reason !== undefined && reasons[reason] !== undefined)
    return reasons[reason] ?? S.errors.UNKNOWN;
  const message = isKnown(code) ? table[code] : undefined;
  return withLimit(message ?? S.errors.UNKNOWN, limitMinutes);
}

function withLimit(text: string, limitMinutes: number | undefined): string {
  if (limitMinutes === undefined) return text.replace(' of {limit}', '');
  return fmt(text, { limit: formatHours(limitMinutes) });
}

/** Rate-limit refusals say how long to wait, in whole seconds, rounded up. */
function withWait(code: string, text: string, ms: number | undefined): string {
  if (code !== 'RATE_LIMITED' || ms === undefined) return text;
  const n = Math.max(1, Math.ceil(ms / 1000));
  return `${text} ${fmt(n === 1 ? S.exams.waitOne : S.exams.waitRetry, { n })}`;
}

/** Turns any thrown value into an ApiError so screens handle one shape. */
export function toApiError(value: unknown): ApiError {
  if (isApiError(value)) return value;
  const network = value instanceof TypeError;
  return new ApiError(network ? 'NETWORK' : 'UNKNOWN');
}
