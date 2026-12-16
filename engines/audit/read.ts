import { record } from './record';
import { invalidInput } from './errors';
import { requireId } from './paths';
import { denyAllFields } from './sanitize';
import type { AuditTx, ReadDeps } from './ports';

/** The part of the caller's context a read log needs (the identity engine's `Ctx` fits). */
export interface ReadCtx {
  readonly orgId: string;
  readonly pid: string;
}

/**
 * Logs a read of a protected record: an entry with `action: 'read'`, the reader as actor, the
 * record's full path as target and the purpose as the reason. Returns the entry's ID.
 */
export async function recordRead(
  tx: AuditTx,
  ctx: ReadCtx,
  target: string,
  purpose: string,
  deps: ReadDeps,
): Promise<string> {
  if (typeof ctx !== 'object' || ctx === null) throw invalidInput('The caller is not valid.');
  if (typeof deps.now !== 'function') throw invalidInput('A clock is required.');
  const now = deps.now();
  if (!(now instanceof Date) || Number.isNaN(now.getTime()))
    throw invalidInput('The clock returned an invalid time.');
  const entry = {
    actorId: ctx.pid,
    action: 'read',
    target,
    at: now.toISOString(),
    reason: purpose,
  };
  return record(tx, requireId(ctx.orgId, 'organization'), entry, {
    ...deps,
    allowField: denyAllFields,
  });
}

/**
 * Runs `read` and logs it in the same transaction. The result is returned only after the log
 * entry is written (fail closed): if logging throws, the caller gets the error, never the data.
 * When the read itself throws, nothing is logged because nothing was read. The entry is create-
 * only, so the transaction as a whole fails if the store refuses it at commit.
 */
export async function withAuditedRead<T>(
  tx: AuditTx,
  ctx: ReadCtx,
  target: string,
  purpose: string,
  read: () => Promise<T>,
  deps: ReadDeps,
): Promise<T> {
  const result = await read();
  await recordRead(tx, ctx, target, purpose, deps);
  return result;
}
