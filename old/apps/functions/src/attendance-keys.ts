import type { CodeKeyPort, CodeKeys } from '@scheduler/engine-attendance';

interface RawKey {
  readonly id?: unknown;
  readonly secret?: unknown;
}

function keyOf(raw: RawKey | undefined) {
  if (raw === undefined || typeof raw.id !== 'string' || typeof raw.secret !== 'string')
    throw new Error('The check-in key secret is not valid.');
  return { id: raw.id, secret: Uint8Array.from(Buffer.from(raw.secret, 'base64')) };
}

/**
 * The key port over one Secret Manager secret (bound to the function with `defineSecret`).
 * The secret holds JSON: `{"current":{"id","secret"}}` and, during a rotation, `"previous"` and
 * `"rotatedAt"`; every `secret` is base64 of at least 32 random bytes. The engine checks the
 * keys again (length, IDs, rotation time). The text is read each call, so a rotation takes
 * effect at once, and it is never logged.
 */
// @rule R-CHK-009
export function secretKeyPort(read: () => string): CodeKeyPort {
  return {
    load(): Promise<CodeKeys> {
      const json = JSON.parse(read()) as {
        current?: RawKey;
        previous?: RawKey;
        rotatedAt?: string;
      };
      const current = keyOf(json.current);
      if (json.previous === undefined) return Promise.resolve({ current });
      const rotatedAt = json.rotatedAt as string;
      return Promise.resolve({ current, previous: keyOf(json.previous), rotatedAt });
    },
  };
}
