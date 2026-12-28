import { releaseForDeletion } from './object-holds';
import { jobPath, destructionPath } from './paths';
import type { ImportDeps } from './ports';
import type { JobDoc } from './types';

export type DestroyReason = 'refused' | 'committed' | 'abandoned' | 'failed';

/**
 * Deletes the raw file and writes a destruction record with no personal data (I9-5). The file
 * goes first (removing a missing file is harmless); the record and the cleared `fileRef` follow
 * in one transaction, so a crash in between is finished by the sweep.
 */
export async function destroyFile(
  deps: ImportDeps,
  orgId: string,
  unitId: string,
  importId: string,
  reason: DestroyReason,
): Promise<void> {
  const ref = await deps.runtime.transact(async (s) => {
    const job = await s.tx.get<JobDoc>(jobPath(orgId, unitId, importId));
    return job?.fileRef ?? null;
  });
  if (ref === null) return;
  await releaseForDeletion(deps, { orgId, unitId }, ref);
  await deps.files.remove(ref);
  await deps.runtime.transact(async (s) => {
    const job = await s.tx.get<JobDoc>(jobPath(orgId, unitId, importId));
    if (job === undefined || job.fileRef === null) return;
    const at = s.now().toISOString();
    s.tx.set(jobPath(orgId, unitId, importId), {
      ...job,
      fileRef: null,
      updatedAt: at,
      updatedBy: 'system',
    });
    s.tx.set(destructionPath(orgId, `${importId}-file`), {
      orgId,
      unitId,
      importId,
      kind: 'import_file',
      reason,
      at,
    });
  });
}
