import { AttendanceError } from './errors';
import type { AttendanceDeps, CodeKey, CodeKeys } from './ports';
import { instantOf, isId } from './validate';

export const MIN_KEY_BYTES = 32;
/** A rotation time further ahead than this (clock skew) is refused. */
export const MAX_ROTATION_SKEW_MS = 120_000;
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
 * key needs a different ID and the instant of the rotation (not more than 2 minutes ahead). Nothing is defaulted.
 */
// @rule R-CHK-009
export async function loadKeys(deps: AttendanceDeps): Promise<CodeKeys> {
  const now = await deps.runtime.snapshot((r) => Promise.resolve(r.now().getTime()));
  const raw = (await deps.keys.load()) as unknown as {
    current?: unknown;
    previous?: unknown;
    rotatedAt?: unknown;
  } | null;
  const current = copyKey(raw?.current);
  if (raw?.previous === undefined) return { current };
  const previous = copyKey(raw.previous);
  const rotated = instantOf(raw.rotatedAt);
  if (previous.id === current.id || rotated === undefined) throw bad();
  if (rotated > now + MAX_ROTATION_SKEW_MS) throw bad();
  return { current, previous, rotatedAt: raw.rotatedAt as string };
}
