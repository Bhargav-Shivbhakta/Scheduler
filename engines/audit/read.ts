import { cleanDisclosure, type Disclosure } from './disclosure';
import { invalidInput } from './errors';
import { requireId } from './paths';
import type { AuditTx, ReadDeps } from './ports';
import { record } from './record';
import { denyAllFields } from './sanitize';

/** The part of the caller's context a read log needs (the identity engine's `Ctx` fits). */
export interface ReadCtx {
  readonly orgId: string;
  readonly pid: string;
}

/** Writes the read entry; a disclosure may name no subjects here (`list` of an empty page). */
// @rule R-PRV-025
// @rule R-SEC-047
export async function writeRead(
  tx: AuditTx,
  ctx: ReadCtx,
  target: string,
  disclosure: Disclosure,
  deps: ReadDeps,
): Promise<string> {
  if (typeof ctx !== 'object' || ctx === null) throw invalidInput('The caller is not valid.');
  const orgId = requireId(ctx.orgId, 'organization');
  const entry = { actorId: ctx.pid, action: 'read', target, disclosure };
  return record(tx, orgId, entry, { ...deps, allowField: denyAllFields });
}

/**
 * Logs a read of a protected record as a structured disclosure record: the person IDs whose
 * records were read, the recipient and its kind, the basis, the purpose and the retention
 * categories, all from fixed enums or IDs (no free text). At least one subject is required.
 * Returns the entry's ID.
 */
// @rule R-PRV-025
export async function recordRead(
  tx: AuditTx,
  ctx: ReadCtx,
  target: string,
  disclosure: Disclosure,
  deps: ReadDeps,
): Promise<string> {
  const clean = cleanDisclosure(disclosure);
  if (clean.subjectIds.length < 1) throw invalidInput('A read must name at least one subject.');
  return writeRead(tx, ctx, target, clean, deps);
}

/**
 * Runs `read` and logs it in the same transaction. `disclosure` is fixed, or computed from the
 * result (to name the subjects actually returned). The result is returned only after the log
 * entry is written (fail closed): if logging throws, the caller gets the error, never the data.
 * When the read itself throws, nothing is logged because nothing was read. The entry is create-
 * only, so the transaction as a whole fails if the store refuses it at commit. The caller must
 * hand the data on only after the transaction commits (see the README).
 */
export async function withAuditedRead<T>(
  tx: AuditTx,
  ctx: ReadCtx,
  target: string,
  disclosure: Disclosure | ((result: T) => Disclosure),
  read: () => Promise<T>,
  deps: ReadDeps,
): Promise<T> {
  const result = await read();
  const d = typeof disclosure === 'function' ? disclosure(result) : disclosure;
  await recordRead(tx, ctx, target, d, deps);
  return result;
}
