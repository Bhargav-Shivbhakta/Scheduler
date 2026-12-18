import { attentionList, isHealthError, unwrapRead } from '@scheduler/engine-health';
import type { HealthErrorCode, HealthRuntime } from '@scheduler/engine-health';
import { resolveSessionChecked } from '@scheduler/engine-identity';
import { callableCode } from './identity-handlers';
import type { Runtime } from './identity-handlers';

export interface HealthRuntimes {
  readonly identity: Runtime;
  readonly health: HealthRuntime;
}

const CODES = {
  INVALID_INPUT: 'invalid-argument',
  RECORD_INVALID: 'internal',
  NOT_AUTHORIZED: 'permission-denied',
} as const satisfies Record<HealthErrorCode, string>;

/** Maps an engine error to a callable error; a stored-record failure never shows more than a sentence. */
export function healthCallableCode(error: unknown) {
  if (isHealthError(error)) {
    const message =
      error.code === 'RECORD_INVALID' ? 'Something went wrong. Try again.' : error.message;
    return { code: CODES[error.code], message, appCode: error.code };
  }
  return callableCode(error);
}

/**
 * `health.attention(unitPath, page)`: a unit admin's audited read of that unit's list (R-HLT-007).
 * A records-only session, another unit's admin and everyone else are refused, and the refusal is
 * audited; the data leaves only after the commit.
 */
export async function healthAttention(rawToken: unknown, data: unknown, rt: HealthRuntimes) {
  const ctx = await rt.identity.transact((deps) => resolveSessionChecked(rawToken, deps));
  return unwrapRead(await rt.health.transact((scope) => attentionList(ctx, data, scope)));
}
