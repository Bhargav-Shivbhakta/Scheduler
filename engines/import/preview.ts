import { requireRole } from '../identity';
import type { Ctx } from '../identity';
import { needsSecondConfirmation } from './commit';
import { invalid } from './errors';
import { loadJob } from './job';
import { emailIndexPath, personPath, requireId, sourcePath } from './paths';
import type { ImportDeps, ImportScope } from './ports';
import type { JobDoc } from './types';
import type { SourceDoc } from './removal-plan';
import { audit } from './trail';
import { parseUnitPath } from './unit-path';

export interface RemovalPreview {
  readonly count: number;
  readonly needsSecondConfirmation: boolean;
  /** One page of people, by name; the admin types `count` to confirm. Every name can be reached. */
  readonly people: readonly { readonly personId: string; readonly displayName: string }[];
  /** Pass this as `cursor` for the next page; null on the last page. */
  readonly nextCursor: number | null;
}

const SHOWN = 100;

function requireCursor(v: unknown): number {
  if (typeof v !== 'number' || !Number.isSafeInteger(v) || v < 0) throw invalid('Bad page.');
  return v;
}

async function personOf(s: ImportScope, job: JobDoc, key: string) {
  const src = await s.tx.get<SourceDoc>(sourcePath(job.orgId, job.unitId, job.termId, key));
  if (src === undefined) return undefined;
  const idx = await s.tx.get<{ pid: string }>(emailIndexPath(job.orgId, src.emailLower));
  if (idx === undefined) return undefined;
  const who = await s.tx.get<{ displayName: string }>(personPath(job.orgId, idx.pid));
  return who === undefined ? undefined : { personId: idx.pid, displayName: who.displayName };
}

/** The people a roster commit would remove, before the admin confirms (I9-1); the read is audited. */
export async function previewRemovals(
  ctx: Ctx,
  unitPath: unknown,
  importId: unknown,
  deps: ImportDeps,
  cursor: unknown = 0,
): Promise<RemovalPreview> {
  requireRole(ctx, unitPath as string, 'unit_admin');
  const { orgId, unitId } = parseUnitPath(unitPath);
  const id = requireId(importId, 'import');
  const from = requireCursor(cursor);
  return deps.runtime.transact(async (s) => {
    const job = await loadJob(s, orgId, unitId, id);
    const people: { personId: string; displayName: string }[] = [];
    for (const key of job.removalKeys.slice(from, from + SHOWN)) {
      const found = await personOf(s, job, key);
      if (found !== undefined) people.push(found);
    }
    await audit(s, orgId, {
      actorId: ctx.pid,
      action: 'import.removalsViewed',
      target: `${unitPath as string}/imports/${id}`,
      after: { removed: job.removalKeys.length, from },
    });
    people.sort((a, b) => a.displayName.localeCompare(b.displayName));
    return {
      count: job.removalKeys.length,
      needsSecondConfirmation: needsSecondConfirmation(job),
      people,
      nextCursor: from + SHOWN < job.removalKeys.length ? from + SHOWN : null,
    };
  });
}
