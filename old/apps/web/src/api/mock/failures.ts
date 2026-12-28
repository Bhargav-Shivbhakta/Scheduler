import { ApiError } from '../errors';
import { ERROR_CODES, type CallableName, type ErrorCode } from '../types';
import { overCapNumbers } from './slots';
import type { MockState } from './state';

export interface Failure {
  readonly name: string;
  readonly code: ErrorCode;
  remaining: number;
  readonly reason?: string;
}

/** Parses `slots.claim:SLOT_TAKEN[:times[:reason]]`, as given in the `mockFail` URL parameter. */
export function parseFailure(text: string): Failure | null {
  const [name, code, times, reason] = text.split(':');
  if (name === undefined || code === undefined) return null;
  if (!(ERROR_CODES as readonly string[]).includes(code) && code !== 'NETWORK') return null;
  const base = { name, code: code as ErrorCode, remaining: Number(times ?? '1') || 1 };
  return reason === undefined ? base : { ...base, reason };
}

const WAIT: readonly string[] = ['BUSY_RETRY', 'RATE_LIMITED'];

/** Builds the refusal for an injected failure, with the details the real server attaches. */
export function failureError(f: Failure, state: MockState, now: number): ApiError {
  if (WAIT.includes(f.code)) {
    return new ApiError(f.code, { retryAfterMs: f.code === 'BUSY_RETRY' ? 1000 : 3000 });
  }
  if (f.code === 'SLOT_TAKEN') {
    return new ApiError(f.code, { similar: state.exams.slice(0, 2).map((r) => r.exam) });
  }
  const first = state.exams[1];
  if ((f.code === 'NEEDS_HOUR_REASON' || f.code === 'NEEDS_OVER_CAP_REQUEST') && first) {
    return new ApiError(f.code, { overCap: overCapNumbers(first, state, now) });
  }
  if (f.code === 'HOUR_CAP_SOFT') {
    return new ApiError(f.code, { limitMinutes: state.hours.limitMinutes });
  }
  const reason = f.reason ?? defaultReason(f.code);
  return reason === undefined ? new ApiError(f.code) : new ApiError(f.code, { reason });
}

function defaultReason(code: ErrorCode): string | undefined {
  if (code === 'NOT_ELIGIBLE') return 'TIME_CONFLICT';
  if (code === 'HOLD_NOT_ALLOWED') return 'NO_PENDING_SURVEY';
  return undefined;
}

export function takeFailure(list: Failure[], name: CallableName): Failure | undefined {
  const hit = list.find((f) => f.name === name && f.remaining > 0);
  if (hit !== undefined) hit.remaining -= 1;
  return hit;
}
