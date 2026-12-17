import { S } from '../copy';

export type ScanFallback = 'manual' | 'denied' | 'timeout' | 'error' | 'unsupported';

/** No code read in this long: the person is moved to the PIN input (P-47). */
export const SCAN_TIMEOUT_MS = 15_000;

const SIX_DIGITS = /(?<!\d)\d{6}(?!\d)/;

/** The six digits in a scanned QR value, or undefined when it holds anything else. */
export const digitsOf = (raw: string): string | undefined => SIX_DIGITS.exec(raw)?.[0];

/** The sentence shown when the scanner hands over to the PIN input; none for a deliberate switch. */
export function fallbackText(why: ScanFallback): string | undefined {
  if (why === 'manual') return undefined;
  const text = {
    denied: S.checkin.scanDenied,
    timeout: S.checkin.scanTimeout,
    error: S.checkin.scanFailed,
    unsupported: S.checkin.scanUnsupported,
  } as const;
  return text[why];
}
