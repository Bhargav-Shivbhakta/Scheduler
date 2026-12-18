import {
  ImportError,
  applyFix,
  commitImport,
  isImportError,
  listIssues,
  previewHosts,
  previewRemovals,
  reinstateWorker,
  requestUpload,
  startImport,
} from '@scheduler/engine-import';
import type { ImportDeps } from '@scheduler/engine-import';
import { refuseInTrial, resolveSessionChecked } from '@scheduler/engine-identity';
import type { Ctx, OrgDoc } from '@scheduler/engine-identity';
import { callableCode } from './identity-handlers';
import type { Runtime } from './identity-handlers';

const CODES = {
  INVALID_INPUT: 'invalid-argument',
  AGREEMENT_REQUIRED: 'failed-precondition',
  DOMAINS_NOT_SET: 'failed-precondition',
  BAD_FILE: 'invalid-argument',
  FILE_TOO_LARGE: 'invalid-argument',
  TOO_MANY_ROWS: 'invalid-argument',
  TOO_MANY_ISSUES: 'invalid-argument',
  TERM_OVERLAP: 'failed-precondition',
  GRADING_DEFAULT_INVALID: 'invalid-argument',
  NOT_FOUND: 'not-found',
  WRONG_STATE: 'failed-precondition',
  OPEN_ISSUES: 'failed-precondition',
  REMOVALS_NOT_CONFIRMED: 'failed-precondition',
  SECOND_CONFIRMATION_REQUIRED: 'failed-precondition',
  TOO_MANY_REMOVALS: 'failed-precondition',
  ATTESTATION_REQUIRED: 'failed-precondition',
  ADDITIONS_NOT_CONFIRMED: 'failed-precondition',
  ACCESS_END_UNSET: 'failed-precondition',
} as const;

/** Maps an import error to a callable error; the message is a plain sentence, never file content. */
export function importCallableCode(error: unknown) {
  if (isImportError(error))
    return { code: CODES[error.code], message: error.message, appCode: error.code };
  return callableCode(error);
}

export interface ImportRuntimes {
  readonly identity: Runtime;
  readonly imports: ImportDeps;
}

/** Who is calling, resolved in its own transaction. */
// @rule R-IMP-030
function session(rawToken: unknown, rt: ImportRuntimes): Promise<Ctx> {
  return rt.identity.transact(async (deps) => {
    const ctx = await resolveSessionChecked(rawToken, deps);
    // Imports are never available in a trial org, and no file is read (T2-017, R-IMP-030).
    refuseInTrial(await deps.tx.get<OrgDoc>(`orgs/${ctx.orgId}`), 'imports');
    return ctx;
  });
}

/** The request must be an object with exactly the allowed keys; the engine checks the values. */
function shaped(data: unknown, keys: readonly string[]): Record<string, unknown> {
  const ok = typeof data === 'object' && data !== null && !Array.isArray(data);
  const record = ok ? (data as Record<string, unknown>) : undefined;
  if (record === undefined || Object.keys(record).some((k) => !keys.includes(k)))
    throw new ImportError('INVALID_INPUT', 'The request is not valid.');
  return record;
}

const START = [
  'unitPath',
  'kind',
  'fileRef',
  'hostsFileRef',
  'termId',
  'term',
  'defaultGradingMinutesPerWeek',
  'mapping',
];

/** Callable `imports.start`: reads the uploaded file and stages it for review. */
export async function importsStart(rawToken: unknown, data: unknown, rt: ImportRuntimes) {
  return startImport(await session(rawToken, rt), shaped(data, START), rt.imports);
}

/** Callable `imports.issues`: the review screen's list. */
export async function importsIssues(rawToken: unknown, data: unknown, rt: ImportRuntimes) {
  const r = shaped(data, ['unitPath', 'importId']);
  return listIssues(await session(rawToken, rt), r['unitPath'], r['importId'], rt.imports);
}

/** Callable `imports.fix`: one one-click fix. */
export async function importsFix(rawToken: unknown, data: unknown, rt: ImportRuntimes) {
  const r = shaped(data, ['unitPath', 'importId', 'issueId', 'fix']);
  return applyFix(await session(rawToken, rt), r, rt.imports);
}

/** Callable `imports.commit`: runs (or resumes) the numbered commit steps. */
export async function importsCommit(rawToken: unknown, data: unknown, rt: ImportRuntimes) {
  const r = shaped(data, [
    'unitPath',
    'importId',
    'confirmRemovals',
    'confirmRemovalsAgain',
    'attestStudentEmployees',
    'confirmAdditions',
  ]);
  return commitImport(await session(rawToken, rt), r, rt.imports);
}

/** Callable `imports.previewRemovals`: who a roster commit would remove (an audited read). */
export async function importsPreviewRemovals(rawToken: unknown, data: unknown, rt: ImportRuntimes) {
  const r = shaped(data, ['unitPath', 'importId', 'cursor']);
  const ctx = await session(rawToken, rt);
  return previewRemovals(ctx, r['unitPath'], r['importId'], rt.imports, r['cursor'] ?? 0);
}

/** Callable `imports.previewHosts`: the hosts a schedule commit would use, by email or name (never an ID). */
export async function importsPreviewHosts(rawToken: unknown, data: unknown, rt: ImportRuntimes) {
  const r = shaped(data, ['unitPath', 'importId', 'cursor']);
  const ctx = await session(rawToken, rt);
  return previewHosts(ctx, r['unitPath'], r['importId'], rt.imports, r['cursor'] ?? 0);
}

/** Callable `imports.uploadUrl`: a signed one-time upload address for a file this unit's admin will import. */
export async function importsUploadUrl(rawToken: unknown, data: unknown, rt: ImportRuntimes) {
  const r = shaped(data, ['unitPath', 'format']);
  return requestUpload(await session(rawToken, rt), r, rt.imports);
}

/** Callable `imports.reinstate`: undo one roster removal within the term. */
export async function importsReinstate(rawToken: unknown, data: unknown, rt: ImportRuntimes) {
  const r = shaped(data, ['unitPath', 'termId', 'personId']);
  return reinstateWorker(await session(rawToken, rt), r, rt.imports);
}
