import { HttpsError } from 'firebase-functions/v2/https';
import type { FunctionsErrorCode } from 'firebase-functions/v2/https';

/** Calendar and Booking callables report their own typed errors (appCode, and reason for Booking). */
export async function guardWith<T>(
  map: (e: unknown) => {
    code: FunctionsErrorCode;
    message: string;
    appCode?: string;
    reason?: string;
    details?: Record<string, number | string>;
  },
  work: () => Promise<T>,
): Promise<T> {
  try {
    return await work();
  } catch (error) {
    const { code, message, appCode, reason, details } = map(error);
    throw new HttpsError(code, message, { appCode, reason, ...(details ? { details } : {}) });
  }
}
