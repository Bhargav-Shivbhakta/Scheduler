import { AttendanceError, recordInvalid } from './errors';
import { rateLimitPathOf } from './paths';
import { withRetry } from './retry';
import type { BookingRuntime } from '../booking';
import { CHECKIN_ATTEMPTS, CHECKIN_ATTEMPT_WINDOW_MS } from './types';
import { asRecord, iso, nowMs } from './validate';

function attemptsOf(raw: unknown): number[] {
  if (raw === undefined) return [];
  const list = asRecord(raw)?.['attempts'];
  const ok =
    Array.isArray(list) &&
    list.length <= CHECKIN_ATTEMPTS &&
    list.every((t) => typeof t === 'number' && Number.isSafeInteger(t));
  if (!ok) throw recordInvalid('attempt counter');
  return list as number[];
}

/**
 * Counts one check-in attempt of this person: at most 5 in any minute, kept on the server in a
 * document nobody reads (R-CHK-008). The 6th inside the window is refused with RATE_LIMITED and
 * writes nothing. It stores only instants, never what was typed. It runs in its own transaction
 * before the check, so a wrong code is counted even though the check itself throws.
 */
// @rule R-CHK-008
// @rule R-API-053
export function takeAttempt(
  runtime: BookingRuntime,
  orgId: string,
  personId: string,
): Promise<void> {
  const path = rateLimitPathOf(orgId, personId);
  return withRetry(runtime, async (scope) => {
    const now = nowMs(scope.now);
    const recent = attemptsOf(await scope.tx.get<unknown>(path)).filter(
      (t) => now - t < CHECKIN_ATTEMPT_WINDOW_MS,
    );
    if (recent.length >= CHECKIN_ATTEMPTS)
      throw new AttendanceError('RATE_LIMITED', 'Too many attempts. Wait a minute.', {
        retryAfterMs: Math.max(1000, CHECKIN_ATTEMPT_WINDOW_MS - (now - (recent[0] as number))),
      });
    scope.tx.set(path, { attempts: [...recent, now], updatedAt: iso(now) });
  });
}
