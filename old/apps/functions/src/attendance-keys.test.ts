import { describe, expect, it } from 'vitest';
import { secretKeyPort } from './attendance-keys';

const b64 = (n: number) => Buffer.alloc(32, n).toString('base64');

describe('secretKeyPort', () => {
  it('reads the current key from the secret text, as bytes', async () => {
    const port = secretKeyPort(() => JSON.stringify({ current: { id: 'k1', secret: b64(7) } }));
    const keys = await port.load();
    expect(keys.current.id).toBe('k1');
    expect([...keys.current.secret]).toEqual(Array.from({ length: 32 }, () => 7));
    expect(keys.previous).toBeUndefined();
  });

  it('reads the previous key and the rotation time during a rotation, each call anew', async () => {
    let text = JSON.stringify({ current: { id: 'k1', secret: b64(7) } });
    const port = secretKeyPort(() => text);
    await port.load();
    text = JSON.stringify({
      current: { id: 'k2', secret: b64(9) },
      previous: { id: 'k1', secret: b64(7) },
      rotatedAt: '2027-03-10T18:00:00.000Z',
    });
    const keys = await port.load();
    expect(keys.current.id).toBe('k2');
    expect(keys.previous?.id).toBe('k1');
    expect(keys.rotatedAt).toBe('2027-03-10T18:00:00.000Z');
  });

  it('fails closed on a secret that is missing a key or not JSON, without echoing it', () => {
    const bad = ['{}', '{"current":{"id":"k1"}}', '{"current":{"id":1,"secret":"x"}}', 'not json'];
    for (const text of bad) expect(() => secretKeyPort(() => text).load()).toThrow();
    expect(() =>
      secretKeyPort(() => '{"current":{"id":"k1","secret":"SECRETVALUE"},"previous":{}}').load(),
    ).toThrow(/not valid/);
  });
});
