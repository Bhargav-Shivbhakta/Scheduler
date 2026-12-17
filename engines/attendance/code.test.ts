import { describe, expect, it } from 'vitest';
import {
  acceptedWindows,
  codeFor,
  matchesCode,
  parseQrPayload,
  qrPayloadOf,
  windowOf,
} from './code';
import { KEY_A, KEY_B, START } from './testing.fakes';

const keys = { current: KEY_A };
const W = windowOf(START);
const at = (offsetMs: number) => W * 60_000 + offsetMs;

describe('codeFor', () => {
  it('[R-CHK-004] is 6 digits from HMAC(key, event, person, window), the same for the same inputs', () => {
    const code = codeFor(KEY_A, 'e1', 'w1', W);
    expect(code).toMatch(/^\d{6}$/);
    expect(codeFor(KEY_A, 'e1', 'w1', W)).toBe(code);
    expect(codeFor(KEY_B, 'e1', 'w1', W)).not.toBe(code);
    expect(codeFor(KEY_A, 'e2', 'w1', W)).not.toBe(code);
    expect(codeFor(KEY_A, 'e1', 'w2', W)).not.toBe(code);
    expect(codeFor(KEY_A, 'e1', 'w1', W + 1)).not.toBe(code);
  });

  it('[R-CHK-004] keeps leading zeros and separates IDs so two pairs never run together', () => {
    const seen = new Set<string>();
    for (let w = 0; w < 400; w += 1) seen.add(codeFor(KEY_A, 'e1', 'w1', w));
    expect([...seen].every((c) => c.length === 6)).toBe(true);
    expect([...seen].some((c) => c.startsWith('0'))).toBe(true);
    expect(codeFor(KEY_A, 'ab', 'c', W)).not.toBe(codeFor(KEY_A, 'a', 'bc', W));
  });
});

describe('windows', () => {
  it('[R-CHK-005] rotates every 60 seconds', () => {
    expect(windowOf(at(0))).toBe(W);
    expect(windowOf(at(59_999))).toBe(W);
    expect(windowOf(at(60_000))).toBe(W + 1);
    expect(codeFor(KEY_A, 'e1', 'w1', W)).not.toBe(codeFor(KEY_A, 'e1', 'w1', W + 1));
  });

  it('[R-CHK-007] accepts the previous window only for the first 10 seconds of the new one', () => {
    expect(acceptedWindows(at(0))).toEqual([W, W - 1]);
    expect(acceptedWindows(at(9_999))).toEqual([W, W - 1]);
    expect(acceptedWindows(at(10_000))).toEqual([W]);
    expect(acceptedWindows(at(59_999))).toEqual([W]);
  });
});

describe('matchesCode', () => {
  const old = codeFor(KEY_A, 'e1', 'w1', W - 1);
  const now = codeFor(KEY_A, 'e1', 'w1', W);

  it('[R-CHK-007] takes the current code, takes the last one inside the grace, refuses it after', () => {
    expect(matchesCode(keys, 'e1', 'w1', at(30_000), now)).toBe(true);
    expect(matchesCode(keys, 'e1', 'w1', at(9_999), old)).toBe(true);
    expect(matchesCode(keys, 'e1', 'w1', at(10_000), old)).toBe(false);
    expect(matchesCode(keys, 'e1', 'w1', at(30_000), codeFor(KEY_A, 'e1', 'w1', W + 1))).toBe(
      false,
    );
  });

  it("[R-CHK-006] refuses another person's valid code and another event's code", () => {
    const other = codeFor(KEY_A, 'e1', 'w2', W);
    expect(matchesCode(keys, 'e1', 'w1', at(30_000), other)).toBe(false);
    expect(matchesCode(keys, 'e1', 'w1', at(30_000), codeFor(KEY_A, 'e2', 'w1', W))).toBe(false);
  });

  it('refuses a wrong length without comparing it to anything', () => {
    expect(matchesCode(keys, 'e1', 'w1', at(30_000), now.slice(0, 5))).toBe(false);
    expect(matchesCode(keys, 'e1', 'w1', at(30_000), `${now}0`)).toBe(false);
    expect(matchesCode(keys, 'e1', 'w1', at(30_000), '')).toBe(false);
  });

  it('during a rotation the old key is accepted for 70 seconds, then not', () => {
    const rotatedAt = new Date(at(0)).toISOString();
    const both = { current: KEY_B, previous: KEY_A, rotatedAt };
    const oldKeyCode = codeFor(KEY_A, 'e1', 'w1', W);
    expect(matchesCode(both, 'e1', 'w1', at(10_000), oldKeyCode)).toBe(true);
    expect(matchesCode(both, 'e1', 'w1', at(70_000), oldKeyCode)).toBe(false);
    expect(matchesCode(both, 'e1', 'w1', at(10_000), codeFor(KEY_B, 'e1', 'w1', W))).toBe(true);
    expect(matchesCode({ current: KEY_B }, 'e1', 'w1', at(10_000), oldKeyCode)).toBe(false);
  });
});

describe('QR payload', () => {
  it('[R-CHK-004] holds the event ID and the code and never the person ID', () => {
    const qr = qrPayloadOf('e1', '012345');
    expect(qr).toBe('checkin:v1:e1:012345');
    expect(parseQrPayload(qr)).toEqual({ eventId: 'e1', code: '012345' });
    expect(parseQrPayload('checkin:v1:e1:12345')).toBeUndefined();
    expect(parseQrPayload('other:e1:012345')).toBeUndefined();
    expect(parseQrPayload(42)).toBeUndefined();
  });
});
