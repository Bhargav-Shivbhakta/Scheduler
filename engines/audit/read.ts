import { cleanDisclosure, type Disclosure } from './disclosure';
import { invalidInput } from './errors';
import { serverInstant } from './entry';
import { requireId, unitOfTarget } from './paths';
import type { AuditTx, ReadDeps } from './ports';
import { record } from './record';
import { copyOwn, denyAllFields } from './sanitize';

/** The part of the caller's context a read log needs (the identity engine's `Ctx` fits). */
export interface ReadCtx {
  readonly orgId: string;
  readonly pid: string;
}

/** Copies the caller's organization and person once, checked, so later reads cannot differ. */
function cleanCtx(ctx: unknown): ReadCtx {
  const c = copyOwn(ctx);
  if (c === undefined) throw invalidInput('The caller is not valid.');
  return { orgId: requireId(c.orgId, 'organization'), pid: requireId(c.pid, 'person') };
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
  const caller = cleanCtx(ctx);
  const clean = cleanDisclosure(disclosure);
  if (clean.recipient !== caller.pid)
    throw invalidInput('The recipient must be the person who reads.');
  const entry = { actorId: caller.pid, action: 'read' as const, target, disclosure: clean };
  return record(tx, caller.orgId, entry, { ...deps, allowField: denyAllFields });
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
 * Runs `read` and logs it in the same transaction. The caller, target, clock and (when fixed)
 * disclosure are validated BEFORE `read` runs, so a bad call never reads. A disclosure computed
 * from the result (to name the subjects actually returned) can only be validated after it. The result is returned only after the log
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
  const caller = cleanCtx(ctx);
  unitOfTarget(caller.orgId, target);
  serverInstant(deps.now);
  if (typeof disclosure !== 'function') cleanDisclosure(disclosure);
  const result = await read();
  const d = typeof disclosure === 'function' ? disclosure(result) : disclosure;
  await recordRead(tx, caller, target, d, deps);
  return result;
}
