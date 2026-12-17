import type { BookingRuntime, TxScope } from '../booking';
import { AttendanceError, invalidInput } from './errors';

export const MAX_RETRIES = 5;
const BASE_MS = 20;
const CAP_MS = 1000;

/**
 * Runs one transaction body; when another transaction got in the way it waits (jittered
 * back-off) and starts again from scratch, so every read is repeated. After 5 retries it gives
 * up with BUSY_RETRY. Any other error goes straight to the caller.
 */
export async function withRetry<T>(
  runtime: BookingRuntime,
  body: (scope: TxScope) => Promise<T>,
): Promise<T> {
  let retry = 0;
  for (;;) {
    try {
      return await runtime.transact(body);
    } catch (error) {
      if (!runtime.isContention(error)) throw error;
      if (retry >= MAX_RETRIES) throw new AttendanceError('BUSY_RETRY', 'Busy. Try again.');
      const jitter = runtime.random();
      if (!(jitter >= 0 && jitter < 1)) throw invalidInput('The jitter must be in [0, 1).');
      await runtime.sleep(Math.floor(Math.min(CAP_MS, BASE_MS * 2 ** retry) * (0.5 + jitter / 2)));
      retry += 1;
    }
  }
}
