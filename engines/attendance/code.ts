import { createHmac, timingSafeEqual } from 'node:crypto';
import { CODE_DIGITS, CODE_GRACE_MS, CODE_WINDOW_MS } from './types';
import type { CodeKey, CodeKeys } from './ports';
import { instantOf } from './validate';

/** The code rotates every 60 seconds (R-CHK-005). */
// @rule R-CHK-005
export const windowOf = (ms: number): number => Math.floor(ms / CODE_WINDOW_MS);
const QR_PREFIX = 'checkin:v1:';

/**
 * HMAC(secret key, eventId + personId + 60-second window) as 6 digits (R-CHK-004). The input
 * is separated by newlines so two IDs can never run together into another pair.
 */
// @rule R-CHK-004
export function codeFor(key: CodeKey, eventId: string, personId: string, window: number): string {
  const mac = createHmac('sha256', key.secret)
    .update(`attendance.v1\n${eventId}\n${personId}\n${window}`)
    .digest();
  const value = mac.readUInt32BE(mac.readUInt8(mac.length - 1) & 0x0f) & 0x7fffffff;
  return String(value % 10 ** CODE_DIGITS).padStart(CODE_DIGITS, '0');
}

/** The QR payload: the code and the event ID only, never a person ID (legal T11-5). */
// @rule R-CHK-022
export const qrPayloadOf = (eventId: string, code: string): string =>
  `${QR_PREFIX}${eventId}:${code}`;

/** The windows a code may come from now: the current one, and the last one for 10 seconds. */
export function acceptedWindows(now: number): number[] {
  const current = windowOf(now);
  return now - current * CODE_WINDOW_MS < CODE_GRACE_MS ? [current, current - 1] : [current];
}

/** Keys that may have issued a code now: the current key, and the old one during a rotation. */
function activeKeys(keys: CodeKeys, now: number): CodeKey[] {
  const rotated = instantOf(keys.rotatedAt);
  const old =
    keys.previous !== undefined &&
    rotated !== undefined &&
    now < rotated + CODE_WINDOW_MS + CODE_GRACE_MS;
  return old ? [keys.current, keys.previous as CodeKey] : [keys.current];
}

/**
 * True when `input` is the worker's code for an accepted window under an active key (R-CHK-006,
 * R-CHK-007). Every candidate is compared, in constant time, without stopping at the first hit.
 */
// @rule R-CHK-006
// @rule R-CHK-007
export function matchesCode(
  keys: CodeKeys,
  eventId: string,
  personId: string,
  now: number,
  input: string,
): boolean {
  const given = Buffer.from(input, 'utf8');
  let hit = 0;
  for (const key of activeKeys(keys, now)) {
    for (const window of acceptedWindows(now)) {
      const want = Buffer.from(codeFor(key, eventId, personId, window), 'utf8');
      hit |= given.length === want.length && timingSafeEqual(given, want) ? 1 : 0;
    }
  }
  return hit === 1;
}

/** Reads a QR payload back into its event ID and code; anything else is undefined. */
export function parseQrPayload(payload: unknown): { eventId: string; code: string } | undefined {
  const m =
    typeof payload === 'string' ? /^checkin:v1:([A-Za-z0-9_-]{1,48}):(\d{6})$/.exec(payload) : null;
  return m ? { eventId: m[1] as string, code: m[2] as string } : undefined;
}
