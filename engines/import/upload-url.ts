import { requireRole } from '../identity';
import type { Ctx } from '../identity';
import { invalid } from './errors';
import { MAX_FILE_BYTES } from './limits';
import type { ImportDeps } from './ports';
import { parseUnitPath } from './unit-path';
import { CSV_TYPE, XLSX_TYPE } from './uploads';

const FORMATS = { csv: CSV_TYPE, xlsx: XLSX_TYPE } as const;
/** A signed upload link lives at most 10 minutes (T-54 (5)). */
export const UPLOAD_URL_SECONDS = 600;

export interface UploadTarget {
  readonly fileRef: string;
  readonly url: string;
  readonly maxBytes: number;
  readonly contentType: string;
  readonly expiresInSeconds: number;
}

/**
 * A one-time upload link for a unit admin of the unit. The object name is chosen here, never by
 * the caller; the link fixes the size limit and the content type and expires in 10 minutes.
 */
export async function requestUpload(
  ctx: Ctx,
  raw: unknown,
  deps: ImportDeps,
): Promise<UploadTarget> {
  const r = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>;
  requireRole(ctx, r['unitPath'] as string, 'unit_admin');
  const { orgId, unitId } = parseUnitPath(r['unitPath']);
  const format = r['format'];
  if (
    Object.keys(r).some((k) => k !== 'unitPath' && k !== 'format') ||
    (format !== 'csv' && format !== 'xlsx')
  )
    throw invalid('The request is not valid.');
  const contentType = FORMATS[format];
  const name = await deps.runtime.transact((s) => Promise.resolve(`u${s.newId()}`));
  const fileRef = `orgs/${orgId}/imports/${unitId}/${name}`;
  const limits = { maxBytes: MAX_FILE_BYTES, contentType, expiresInSeconds: UPLOAD_URL_SECONDS };
  const url = await deps.files.signUpload(fileRef, limits);
  return { fileRef, url, ...limits };
}
