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

/**
 * Deletes uploaded files that no job record points to (an error before or while a job was
 * written, or the faculty file once it has been matched) and writes a destruction record for
 * each, with no personal data. A storage failure never hides the original error: the bucket's
 * 7-day lifecycle rule is the backstop (L-1).
 */
export async function discardUploads(
  deps: ImportDeps,
  where: Where,
  refs: readonly string[],
  reason: DiscardReason,
): Promise<void> {
  for (const ref of refs) {
    try {
      if (reason !== 'lifecycle') await releaseForDeletion(deps, where, ref);
      await deps.files.remove(ref);
    } catch {
      continue;
    }
    await deps.runtime
      .transact((s) => {
        s.tx.set(destructionPath(where.orgId, hashId('u', ref)), {
          orgId: where.orgId,
          unitId: where.unitId,
          kind: 'import_file',
          reason,
          at: s.now().toISOString(),
        });
        return Promise.resolve();
      })
      .catch(() => undefined);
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
