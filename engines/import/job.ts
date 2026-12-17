import { ImportError } from './errors';
import { jobPath, rowsPath } from './paths';
import type { ImportScope } from './ports';
import type { ImportKind, JobDoc, JobStatus, Staged } from './types';
import { IMPORT_KINDS } from './types';

const STATUSES: readonly JobStatus[] = [
  'staging',
  'review',
  'committing',
  'committed',
  'refused',
  'abandoned',
  'failed',
];

/** A job as stored; anything malformed fails closed (NOT_FOUND hides which part was wrong). */
export async function loadJob(
  s: ImportScope,
  orgId: string,
  unitId: string,
  importId: string,
): Promise<JobDoc> {
  const job = await s.tx.get<JobDoc>(jobPath(orgId, unitId, importId));
  const ok =
    job !== undefined &&
    job.orgId === orgId &&
    job.unitId === unitId &&
    IMPORT_KINDS.includes(job.kind as ImportKind) &&
    STATUSES.includes(job.status) &&
    Array.isArray(job.issues) &&
    Number.isSafeInteger(job.chunks) &&
    Number.isSafeInteger(job.commit?.next);
  if (!ok) throw new ImportError('NOT_FOUND', 'That import does not exist.');
  return job;
}

export async function loadChunk(
  s: ImportScope,
  job: JobDoc,
  importId: string,
  index: number,
): Promise<Staged[]> {
  const doc = await s.tx.get<{ rows: Staged[] }>(rowsPath(job.orgId, job.unitId, importId, index));
  if (doc === undefined || !Array.isArray(doc.rows))
    throw new ImportError('NOT_FOUND', 'The staged rows are missing.');
  return doc.rows;
}

export function saveJob(s: ImportScope, importId: string, job: JobDoc, actor: string): void {
  const at = s.now().toISOString();
  s.tx.set(jobPath(job.orgId, job.unitId, importId), { ...job, updatedAt: at, updatedBy: actor });
}

export function requireStatus(job: JobDoc, ...allowed: JobStatus[]): void {
  if (!allowed.includes(job.status))
    throw new ImportError('WRONG_STATE', 'This import cannot be changed in its current state.');
}
