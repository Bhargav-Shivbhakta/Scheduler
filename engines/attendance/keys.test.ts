import { describe, expect, it } from 'vitest';
import { loadKeys } from './keys';
import { KEY_A, KEY_B, MIN, START, codeOf, iso, makeWorld } from './testing.fakes';

const port = (v: unknown) => ({ load: () => Promise.resolve(v as never) });
const load = (v: unknown) => loadKeys({ runtime: makeWorld().runtime, keys: port(v) });
/** The fake clock reads START - 5 minutes. */
const iso0 = iso(START - 10 * MIN);

describe('loadKeys', () => {
  it('reads the keys through the port and copies the secret once', async () => {
    const out = await load({ current: KEY_A });
    expect(out.current.id).toBe('k1');
    expect(out.current.secret).not.toBe(KEY_A.secret);
    expect(out.previous).toBeUndefined();
  });

  it('accepts a previous key with another ID and the instant of the rotation', async () => {
    const out = await load({ current: KEY_B, previous: KEY_A, rotatedAt: iso0 });
    expect(out.previous?.id).toBe('k1');
    expect(out.rotatedAt).toBe(iso0);
  });

  it('fails closed with KEY_INVALID for a missing, short or odd key', async () => {
    const bad = [
      null,
      {},
      { current: { id: 'k1', secret: new Uint8Array(31) } },
      { current: { id: 'k1', secret: 'text-secret-text-secret-text-secret' } },
      { current: { id: '', secret: new Uint8Array(32) } },
      { current: KEY_A, previous: KEY_B },
      { current: KEY_A, previous: KEY_B, rotatedAt: 'tomorrow' },
      { current: KEY_A, previous: KEY_A, rotatedAt: iso0 },
      { current: KEY_A, previous: { id: 'k3', secret: new Uint8Array(8) }, rotatedAt: iso0 },
    ];
    for (const v of bad) expect(await codeOf(load(v))).toBe('KEY_INVALID');
  });
});

describe('loadKeys (rotation time)', () => {
  const rotated = (ms: number) => ({ current: KEY_B, previous: KEY_A, rotatedAt: iso(ms) });
  const now = START - 5 * MIN;

  it('refuses a rotation time more than 2 minutes in the future and takes exactly 2 minutes', async () => {
    expect(await codeOf(load(rotated(now + 2 * MIN + 1)))).toBe('KEY_INVALID');
    expect(await codeOf(load(rotated(now + 2 * MIN)))).toBe('OK');
    expect(await codeOf(load(rotated(now - 60 * MIN)))).toBe('OK');
  });
});
