import { BookingError, invalidInput } from './errors';
import type { BookingRuntime, TxScope } from './ports';

export const MAX_RETRIES = 5;
const BASE_MS = 20;
const CAP_MS = 1000;

/**
 * Runs one transaction body. When another transaction got in the way, it waits (exponential
 * back-off with jitter) and runs the body again from scratch, so every read is repeated. After
 * 5 retries it gives up with BUSY_RETRY (R-CLM-018). Any other error goes straight to the caller.
 */
// @rule R-CLM-018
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
      if (retry >= MAX_RETRIES)
        throw new BookingError('BUSY_RETRY', 'Very high demand on this slot. Try again.');
      const jitter = runtime.random();
      if (!(jitter >= 0 && jitter < 1)) throw invalidInput('The jitter must be in [0, 1).');
      await runtime.sleep(Math.floor(Math.min(CAP_MS, BASE_MS * 2 ** retry) * (0.5 + jitter / 2)));
      retry += 1;
    }
  }
}
