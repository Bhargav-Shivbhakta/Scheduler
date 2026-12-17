import { requireRole } from '../identity';
import type { Ctx } from '../identity';
import { needsSecondConfirmation } from './commit';
import { loadJob } from './job';
import { emailIndexPath, personPath, requireId, sourcePath } from './paths';
import type { ImportDeps } from './ports';
import type { SourceDoc } from './removal-plan';
import { audit } from './trail';
import { parseUnitPath } from './unit-path';

export interface RemovalPreview {
  readonly count: number;
  readonly needsSecondConfirmation: boolean;
  /** First 100 people by name; the admin types `count` to confirm. */
  readonly people: readonly { readonly personId: string; readonly displayName: string }[];
}

const SHOWN = 100;

/** The people a roster commit would remove, before the admin confirms (I9-1); the read is audited. */
export async function previewRemovals(
  ctx: Ctx,
  unitPath: unknown,
  importId: unknown,
  deps: ImportDeps,
): Promise<RemovalPreview> {
  requireRole(ctx, unitPath as string, 'unit_admin');
  const { orgId, unitId } = parseUnitPath(unitPath);
  const id = requireId(importId, 'import');
  return deps.runtime.transact(async (s) => {
    const job = await loadJob(s, orgId, unitId, id);
    const people: { personId: string; displayName: string }[] = [];
    for (const key of job.removalKeys.slice(0, SHOWN)) {
      const src = await s.tx.get<SourceDoc>(sourcePath(orgId, unitId, job.termId, key));
      const idx =
        src === undefined
          ? undefined
          : await s.tx.get<{ pid: string }>(emailIndexPath(orgId, src.emailLower));
      const who =
        idx === undefined
          ? undefined
          : await s.tx.get<{ displayName: string }>(personPath(orgId, idx.pid));
      if (idx !== undefined && who !== undefined)
        people.push({ personId: idx.pid, displayName: who.displayName });
    }
    await audit(s, orgId, {
      actorId: ctx.pid,
      action: 'import.removalsViewed',
      target: `${unitPath as string}/imports/${id}`,
      after: { removed: job.removalKeys.length },
    });
    people.sort((a, b) => a.displayName.localeCompare(b.displayName));
    return {
      count: job.removalKeys.length,
      needsSecondConfirmation: needsSecondConfirmation(job),
      people,
    };
  });
}
