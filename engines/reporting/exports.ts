import { record } from '../audit';
import { invalidInput } from './errors';
import type { CsvFile } from './csv-summary';
import { allowReportField } from './trail';
import { EXPORT_KEEP_MS, LINK_MAX_MS } from './types';
import { isId, nowMs } from './validate';

export interface StoredObject {
  readonly name: string;
  /** When the object was created (epoch ms). */
  readonly createdAt: number;
}

/**
 * The private bucket behind exports (R13-5 a): versioning off, soft delete off, no public
 * access. The platform adapter implements it; nothing here knows what a bucket is.
 */
export interface ExportStore {
  put(name: string, text: string, meta: { fileName: string }): Promise<void>;
  /** A link that lets one download as an attachment named `fileName` until `expiresAtMs`. */
  signedUrl(name: string, fileName: string, expiresAtMs: number): Promise<string>;
  /** Objects under a prefix, oldest first, at most `limit`. */
  list(prefix: string, limit: number): Promise<readonly StoredObject[]>;
  remove(name: string): Promise<void>;
}

export interface Published {
  readonly url: string;
  readonly fileName: string;
  readonly expiresAt: string;
}

/**
 * Stores a committed export and returns its link, valid for 15 minutes at most (R-RPT-007). The
 * file is a download, never an attachment to an email or a push (R13-5 f): this returns a
 * link only to the caller's screen.
 */
export async function publishExport(
  file: CsvFile,
  store: ExportStore,
  now: () => Date,
): Promise<Published> {
  const at = nowMs(now);
  const expires = at + LINK_MAX_MS;
  await store.put(file.objectName, file.text, { fileName: file.fileName });
  const url = await store.signedUrl(file.objectName, file.fileName, expires);
  return { url, fileName: file.fileName, expiresAt: new Date(expires).toISOString() };
}

const OBJECT =
  /^exports\/([A-Za-z0-9_-]{1,64})\/([A-Za-z0-9_-]{1,64})\/([A-Za-z0-9_-]{1,64})\.csv$/;
export const EXPORT_PREFIX = 'exports/';
export const DELETE_PAGE = 100;

export interface DeleteRuntime {
  transact<T>(
    fn: (scope: {
      auditTx: Parameters<typeof record>[0];
      now: () => Date;
      newId: () => string;
    }) => Promise<T>,
  ): Promise<T>;
}

export interface DeleteResult {
  readonly deleted: number;
  readonly failed: number;
}

async function destroy(o: StoredObject, runtime: DeleteRuntime): Promise<boolean> {
  const m = OBJECT.exec(o.name);
  if (!m) return false;
  const [, orgId, unitId, id] = m as unknown as [string, string, string, string];
  if (!isId(id)) return false;
  await runtime
    .transact((scope) =>
      record(
        scope.auditTx,
        orgId,
        {
          actorId: 'system',
          action: 'report.exportDeleted',
          target: `orgs/${orgId}/units/${unitId}`,
          after: { kind: 'csv' },
          categories: ['hours', 'attendance'],
        },
        { ...scope, allowField: allowReportField },
        `csvdel_${id}`,
      ),
    )
    .catch((error: unknown) => {
      if ((error as { code?: string }).code !== 'ALREADY_EXISTS') throw error;
    });
  return true;
}

/**
 * Deletes every export older than 24 hours (R13-5 a). For each one it writes a destruction record
 * (create-only, a fixed ID, so a retry writes none twice) and then removes the object; a failure
 * is counted and retried by the next run. Objects that do not look like ours are left alone.
 */
// @rule R-RPT-007
export async function deleteExpiredExports(
  store: ExportStore,
  runtime: DeleteRuntime,
  now: () => Date,
): Promise<DeleteResult> {
  const cutoff = nowMs(now) - EXPORT_KEEP_MS;
  if (typeof store?.list !== 'function') throw invalidInput('A store is required.');
  let deleted = 0;
  let failed = 0;
  for (const o of await store.list(EXPORT_PREFIX, DELETE_PAGE)) {
    if (o.createdAt > cutoff) continue;
    try {
      if (!(await destroy(o, runtime))) continue;
      await store.remove(o.name);
      deleted += 1;
    } catch {
      failed += 1;
    }
  }
  return { deleted, failed };
}
