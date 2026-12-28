import { BookingError, recordInvalid } from './errors';
import type { Ctx } from '../identity';
import { rateLimitPathOf } from './paths';
import type { BookingRuntime } from './ports';
import { withRetry } from './retry';
import { asRecord, iso, nowMs } from './validate';

export const MAX_ATTEMPTS = 10;
export const RATE_LIMIT_ATTEMPTS = MAX_ATTEMPTS;
export const WINDOW_MS = 10_000;
export const RATE_LIMIT_WINDOW_MS = WINDOW_MS;

function attemptsOf(raw: unknown): number[] {
  const doc = asRecord(raw);
  if (raw === undefined) return [];
  const list = doc?.['attempts'];
  const ok =
    Array.isArray(list) &&
    list.length <= MAX_ATTEMPTS &&
    list.every((t) => typeof t === 'number' && Number.isSafeInteger(t));
  if (!ok) throw recordInvalid('claim rate');
  return list as number[];
}

/**
 * Counts one claim attempt of this person: at most 10 in any 10 seconds, kept server-side in the
 * person's own counter document so a faster client gains nothing (R-CLM-035). The 11th attempt
 * inside the window is refused with RATE_LIMITED and writes nothing.
 */
// @rule R-CLM-035
export function takeClaimAttempt(ctx: Ctx, runtime: BookingRuntime): Promise<void> {
  const path = rateLimitPathOf(ctx.orgId, ctx.pid);
  return withRetry(runtime, async (scope) => {
    const now = nowMs(scope.now);
    const recent = attemptsOf(await scope.tx.get<unknown>(path)).filter((t) => now - t < WINDOW_MS);
    if (recent.length >= MAX_ATTEMPTS)
      throw new BookingError('RATE_LIMITED', 'Too many attempts. Wait a few seconds.');
    scope.tx.set(path, { attempts: [...recent, now], updatedAt: iso(now) });
  });
}
