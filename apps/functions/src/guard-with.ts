import { logger } from 'firebase-functions/v2';
import { HttpsError } from 'firebase-functions/v2/https';
import type { FunctionsErrorCode } from 'firebase-functions/v2/https';

/** What a callable writes to the log: its name, how it ended and how long it took, nothing else. */
export interface CallLog {
  readonly name: string;
  readonly code: string;
  readonly ms: number;
}
export type CallLogger = (entry: CallLog) => void;

const defaultLog: CallLogger = (entry) => logger.info('callable', entry);

interface Mapped {
  code: FunctionsErrorCode;
  message: string;
  appCode?: string;
  reason?: string;
  details?: Record<string, number | string>;
}

/**
 * Calendar and Booking callables report their own typed errors (appCode, and reason for Booking).
 * With a `name`, the call is logged as name, typed code and duration only: never a path, a person,
 * a token or a feed address (R-API-010, R-PRV-014).
 */
// @rule R-API-010
export async function guardWith<T>(
  map: (e: unknown) => Mapped,
  work: () => Promise<T>,
  name?: string,
  log: CallLogger = defaultLog,
  clock: () => number = Date.now,
): Promise<T> {
  const started = clock();
  const note = (code: string) => {
    if (name !== undefined) log({ name, code, ms: clock() - started });
  };
  try {
    const out = await work();
    note('ok');
    return out;
  } catch (error) {
    const { code, message, appCode, reason, details } = map(error);
    note(appCode ?? code);
    throw new HttpsError(code, message, { appCode, reason, ...(details ? { details } : {}) });
  }
}
