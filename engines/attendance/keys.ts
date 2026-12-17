import { AttendanceError } from './errors';
import type { CodeKey, CodeKeyPort, CodeKeys } from './ports';
import { instantOf, isId } from './validate';

export const MIN_KEY_BYTES = 32;
const bad = (): AttendanceError =>
  new AttendanceError('KEY_INVALID', 'The check-in key is not usable.');

function copyKey(raw: unknown): CodeKey {
  const k = raw as { id?: unknown; secret?: unknown } | null;
  const secret = k?.secret;
  if (!isId(k?.id) || !(secret instanceof Uint8Array) || secret.length < MIN_KEY_BYTES) throw bad();
  return { id: k.id, secret: Uint8Array.from(secret) };
}

/**
 * Reads the keys once and checks them (fail closed): the current key is required, a previous
 * key needs a different ID and the instant of the rotation. Nothing is defaulted.
 */
// @rule R-CHK-009
export async function loadKeys(port: CodeKeyPort): Promise<CodeKeys> {
  const raw = (await port.load()) as unknown as {
    current?: unknown;
    previous?: unknown;
    rotatedAt?: unknown;
  } | null;
  const current = copyKey(raw?.current);
  if (raw?.previous === undefined) return { current };
  const previous = copyKey(raw.previous);
  if (previous.id === current.id || instantOf(raw.rotatedAt) === undefined) throw bad();
  return { current, previous, rotatedAt: raw.rotatedAt as string };
}
