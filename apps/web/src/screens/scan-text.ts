import { S } from '../copy';

export type ScanFallback = 'manual' | 'denied' | 'timeout' | 'error' | 'unsupported' | 'wrongEvent';

/** No code read in this long: the person is moved to the PIN input (P-47). */
export const SCAN_TIMEOUT_MS = 15_000;

const PAYLOAD = /^checkin:v1:([A-Za-z0-9_-]+):(\d{6})$/;

export type ScanResult =
  | { readonly kind: 'code'; readonly code: string }
  | { readonly kind: 'wrongEvent' }
  | { readonly kind: 'ignore' };

/**
 * Reads one scanned QR value. Only `checkin:v1:<eventId>:<code>` counts, and only for the exam
 * being checked in to. A code for another exam is refused (the person is sent to the PIN input);
 * anything else is ignored. Never takes "the first six digits" of an unknown text (T-57).
 */
// @rule R-UX-045
export function readScan(raw: string, eventId: string): ScanResult {
  const found = PAYLOAD.exec(raw);
  if (found === null) return { kind: 'ignore' };
  if (found[1] !== eventId) return { kind: 'wrongEvent' };
  return { kind: 'code', code: found[2] ?? '' };
}

/** The id of an event: the last part of its path. */
export const eventIdOf = (eventPath: string): string => eventPath.split('/').pop() ?? '';

/** The sentence shown when the scanner hands over to the PIN input; none for a deliberate switch. */
export function fallbackText(why: ScanFallback): string | undefined {
  if (why === 'manual') return undefined;
  const text = {
    denied: S.checkin.scanDenied,
    timeout: S.checkin.scanTimeout,
    error: S.checkin.scanFailed,
    unsupported: S.checkin.scanUnsupported,
    wrongEvent: S.checkin.scanWrongEvent,
  } as const;
  return text[why];
}
