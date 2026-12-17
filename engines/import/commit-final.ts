import { ENROLLMENT_CATEGORY, PURGE_DOCS_PER_TX } from './limits';
import { rowsOf, rowsPath } from './paths';
import type { ImportDeps } from './ports';
import { saveJob } from './job';
import { audit, event } from './trail';
import type { StepEnv } from './commit-course';

/** The last step: the status flips to committed with one audit entry and one event. */
// @rule R-IMP-017
export async function finalStep(e: StepEnv): Promise<void> {
  const { s, job, importId } = e;
  const c = job.commit;
  const stats = {
    added: c.added,
    changed: c.changed,
    unchanged: c.unchanged,
    removed: c.removed,
    skipped: c.skipped,
    unmatched: c.unmatched,
  };
  await audit(s, job.orgId, {
    actorId: e.ctx.pid,
    action: 'import.committed',
    target: `${e.unitPath}/imports/${importId}`,
    after: { kind: job.kind, termId: job.termId, ...job.counts, ...stats },
    id: `${importId}-F`,
    ...(job.kind === 'roster' ? { categories: [ENROLLMENT_CATEGORY] } : {}),
  });
  await event(
    s,
    job.orgId,
    'import.committed',
    {
      orgId: job.orgId,
      unitId: job.unitId,
      importId,
      kind: job.kind,
      termId: job.termId,
      ...stats,
    },
    `imp-${importId}`,
  );
  saveJob(
    s,
    importId,
    { ...job, status: 'committed', expiresAt: null, commit: { ...c, next: c.next + 1 } },
    e.ctx.pid,
  );
}

/** Deletes the staged rows in transactions of at most 400 documents (staged rows hold people). */
export async function purgeStaging(
  deps: ImportDeps,
  at: { orgId: string; unitId: string; importId: string },
): Promise<void> {
  for (;;) {
    const left = await deps.runtime.transact(async (s) => {
      const docs = await s.tx.list<unknown>(
        rowsOf(at.orgId, at.unitId, at.importId),
        PURGE_DOCS_PER_TX,
      );
      for (const d of docs) s.tx.delete(rowsPath(at.orgId, at.unitId, at.importId, Number(d.id)));
      return docs.length;
    });
    if (left < PURGE_DOCS_PER_TX) return;
  }
}
