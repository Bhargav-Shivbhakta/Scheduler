import { requireRole } from '../identity';
import type { Ctx } from '../identity';
import { invalid } from './errors';
import { loadChunk, loadJob } from './job';
import { requireId } from './paths';
import type { ImportDeps } from './ports';
import { parseUnitPath } from './unit-path';
import type { CourseRow } from './types';

export interface HostLine {
  /** The matched university email, or null when the row has no match yet. */
  readonly email: string | null;
  /** The name written in the file; never a faculty ID. */
  readonly name: string | null;
  readonly sections: number;
}

export interface HostsPreview {
  readonly hosts: readonly HostLine[];
  /** Pass as `cursor` for the next page; null on the last page. */
  readonly nextCursor: number | null;
}

const CHUNKS_PER_PAGE = 20;

/**
 * The hosts a schedule or enrollment commit would use, shown by email or name and never by
 * faculty ID (the ID is not kept anywhere). One page of staged chunks at a time (T-54 (1)).
 */
// @rule R-IMP-011
export async function previewHosts(
  ctx: Ctx,
  unitPath: unknown,
  importId: unknown,
  deps: ImportDeps,
  cursor: unknown = 0,
): Promise<HostsPreview> {
  requireRole(ctx, unitPath as string, 'unit_admin');
  const { orgId, unitId } = parseUnitPath(unitPath);
  const id = requireId(importId, 'import');
  if (typeof cursor !== 'number' || !Number.isSafeInteger(cursor) || cursor < 0)
    throw invalid('Bad page.');
  return deps.runtime.transact(async (s) => {
    const job = await loadJob(s, orgId, unitId, id);
    if (job.kind === 'roster') return { hosts: [], nextCursor: null };
    const lines = new Map<string, HostLine>();
    const last = Math.min(job.chunks, cursor + CHUNKS_PER_PAGE);
    for (let i = cursor; i < last; i++)
      for (const row of (await loadChunk(s, job, id, i)) as CourseRow[]) {
        const who = row.instructorEmail ?? row.instructorName;
        if (row.skipped || who === null) continue;
        const prev = lines.get(who);
        lines.set(who, {
          email: row.instructorEmail,
          name: row.instructorName,
          sections: (prev?.sections ?? 0) + 1,
        });
      }
    return {
      hosts: [...lines].sort(([a], [b]) => a.localeCompare(b)).map(([, line]) => line),
      nextCursor: last < job.chunks ? last : null,
    };
  });
}
