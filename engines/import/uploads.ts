import { readHostsFile } from './analyze-hosts';
import type { HostsOutcome } from './analyze-hosts';
import { ImportError } from './errors';
import { MAX_FILE_BYTES } from './limits';
import { releaseForDeletion } from './object-holds';
import { destructionPath, hashId } from './paths';
import type { ImportDeps } from './ports';

/** The only content types an upload may have: CSV and Excel (R-IMP-001). */
export const CSV_TYPE = 'text/csv';
export const XLSX_TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const ALLOWED_TYPES: readonly string[] = [CSV_TYPE, XLSX_TYPE];

/** Checks the stored object's size and type BEFORE downloading it (T-54 (5)). */
export async function readUpload(deps: ImportDeps, ref: string): Promise<Uint8Array> {
  const meta = await deps.files.stat(ref);
  if (meta === undefined) throw new ImportError('BAD_FILE', 'The file was not uploaded.');
  if (!(meta.size <= MAX_FILE_BYTES))
    throw new ImportError('FILE_TOO_LARGE', 'The file is larger than 5 MB.');
  if (!ALLOWED_TYPES.includes(meta.contentType))
    throw new ImportError('BAD_FILE', 'The file must be a CSV or Excel file.');
  return deps.files.read(ref);
}

export type DiscardReason = 'error' | 'matched' | 'refused' | 'lifecycle';

interface Where {
  readonly orgId: string;
  readonly unitId: string;
}

/** Raises an ops alert; with no alert wired nothing is lost, the object simply stays (T-64). */
function alert(deps: ImportDeps, message: string, reason: DiscardReason): void {
  deps.alert?.(message, { reason });
}

/** The destruction record is written BEFORE the delete, so a failed write keeps the file. */
function record(deps: ImportDeps, where: Where, ref: string, reason: DiscardReason) {
  return deps.runtime.transact((s) => {
    s.tx.set(destructionPath(where.orgId, hashId('u', ref)), {
      orgId: where.orgId,
      unitId: where.unitId,
      kind: 'import_file',
      reason,
      at: s.now().toISOString(),
    });
    return Promise.resolve();
  });
}

/** A file that could not be deleted must not have a record saying it was (best effort). */
function unrecord(deps: ImportDeps, where: Where, ref: string): Promise<void> {
  return deps.runtime
    .transact((s) => {
      s.tx.delete(destructionPath(where.orgId, hashId('u', ref)));
      return Promise.resolve();
    })
    .catch(() => undefined);
}

/**
 * Deletes uploaded files that no job record points to (an error before or while a job was
 * written, or the faculty file once it has been matched) and writes a destruction record for
 * each, with no personal data. A storage failure never hides the original error. A record that
 * cannot be written is an ops alert and the object is KEPT, so the hourly job or the 7-day
 * lifecycle rule destroys it later with its record (T-64, L-1).
 */
// @rule R-IMP-027
export async function discardUploads(
  deps: ImportDeps,
  where: Where,
  refs: readonly string[],
  reason: DiscardReason,
): Promise<void> {
  for (const ref of refs) {
    try {
      await record(deps, where, ref, reason);
    } catch {
      alert(deps, 'ALERT import destruction record failed; file kept', reason);
      continue;
    }
    try {
      if (reason !== 'lifecycle') await releaseForDeletion(deps, where, ref);
      await deps.files.remove(ref);
    } catch {
      await unrecord(deps, where, ref);
      alert(deps, 'ALERT import file could not be deleted; it stays for the next run', reason);
    }
  }
}

/** The faculty file of this request, read in memory; nothing about it survives the request. */
export async function readHosts(
  deps: ImportDeps,
  ref: string | undefined,
  domains: readonly string[],
): Promise<HostsOutcome> {
  if (ref === undefined) return { refused: null, emails: new Map(), skipped: 0 };
  return readHostsFile(await readUpload(deps, ref), domains);
}
