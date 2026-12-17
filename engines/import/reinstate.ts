import { requireRole } from '../identity';
import type { Ctx } from '../identity';
import { ImportError, invalid } from './errors';
import { personPath, removalPath, requireId, sourcePath, emailKey, termPath } from './paths';
import type { ImportDeps, ImportScope } from './ports';
import { audit, event, identityTrail } from './trail';
import { parseUnitPath } from './unit-path';

export interface ReinstateInput {
  readonly unitPath: string;
  readonly termId: string;
  readonly personId: string;
}

async function loadTarget(
  s: ImportScope,
  at: { orgId: string; unitId: string; termId: string },
  pid: string,
) {
  const removal = await s.tx.get<{ status: string }>(
    removalPath(at.orgId, at.unitId, at.termId, pid),
  );
  const term = await s.tx.get<{ endsOn: string }>(termPath(at.orgId, at.termId));
  const person = await s.tx.get<{ emailLower: string; displayName: string }>(
    personPath(at.orgId, pid),
  );
  if (removal?.status !== 'removed' || person === undefined || term === undefined)
    throw invalid('That removal does not exist.');
  if (term.endsOn < s.now().toISOString().slice(0, 10))
    throw new ImportError('WRONG_STATE', 'The term is over.');
  return person;
}

type At = { orgId: string; unitId: string; termId: string };

async function writeReinstated(
  s: ImportScope,
  ctx: Ctx,
  input: ReinstateInput,
  at: At,
  who: { pid: string; email: string },
) {
  s.tx.set(removalPath(at.orgId, at.unitId, at.termId, who.pid), {
    ...at,
    personId: who.pid,
    status: 'reinstated',
    at: s.now().toISOString(),
  });
  s.tx.set(sourcePath(at.orgId, at.unitId, at.termId, emailKey(who.email)), {
    ...at,
    emailLower: who.email,
  });
  const after = { termId: at.termId, status: 'reinstated' };
  await audit(s, at.orgId, {
    actorId: ctx.pid,
    action: 'import.reinstated',
    target: input.unitPath,
    after,
    reason: 'roster_error',
    subjectIds: [who.pid],
  });
  await event(s, at.orgId, 'import.workerReinstated', { ...at, personId: who.pid });
}

/**
 * Undo for a roster removal, within the term, with the fixed reason `roster_error` (I9-2).
 * Access returns through Identity; released slots are NOT restored (the screen says so).
 */
// @rule R-ACC-011
export async function reinstateWorker(
  ctx: Ctx,
  raw: unknown,
  deps: ImportDeps,
): Promise<{ slotsRestored: false }> {
  const input = raw as ReinstateInput;
  requireRole(ctx, input?.unitPath, 'unit_admin');
  const { orgId, unitId } = parseUnitPath(input.unitPath);
  const at = { orgId, unitId, termId: requireId(input.termId, 'term') };
  const pid = requireId(input.personId, 'person');
  return deps.runtime.transact(async (s) => {
    const person = await loadTarget(s, at, pid);
    const rows = [{ email: person.emailLower, displayName: person.displayName }];
    await identityTrail(
      s,
      orgId,
      await deps.identity.upsertRoster(ctx, input.unitPath, rows, s.identity),
    );
    await writeReinstated(s, ctx, input, at, { pid, email: person.emailLower });
    return { slotsRestored: false as const };
  });
}
