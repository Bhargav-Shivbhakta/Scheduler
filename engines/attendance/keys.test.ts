import { describe, expect, it } from 'vitest';
import { loadKeys } from './keys';
import { KEY_A, KEY_B, codeOf } from './testing.fakes';

const port = (v: unknown) => ({ load: () => Promise.resolve(v as never) });
const iso0 = '2027-03-10T18:00:00.000Z';

describe('loadKeys', () => {
  it('reads the keys through the port and copies the secret once', async () => {
    const out = await loadKeys(port({ current: KEY_A }));
    expect(out.current.id).toBe('k1');
    expect(out.current.secret).not.toBe(KEY_A.secret);
    expect(out.previous).toBeUndefined();
  });

  it('accepts a previous key with another ID and the instant of the rotation', async () => {
    const out = await loadKeys(port({ current: KEY_B, previous: KEY_A, rotatedAt: iso0 }));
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
    for (const v of bad) expect(await codeOf(loadKeys(port(v)))).toBe('KEY_INVALID');
  });
});
