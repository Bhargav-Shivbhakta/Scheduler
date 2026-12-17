import { HttpsError, onCall } from 'firebase-functions/v2/https';
import {
  importCallableCode,
  importsCommit,
  importsFix,
  importsIssues,
  importsPreviewRemovals,
  importsReinstate,
  importsStart,
} from './import-handlers';
import { realImportDeps } from './import-wiring';
import { realRuntime } from './wiring';

// Callables require App Check (R-SEC-016). Deployed names: imports-start, imports-commit, ...
const options = { enforceAppCheck: true } as const;

/** Import callables report their own typed errors (appCode shows the right screen). */
async function importing<T>(work: () => Promise<T>): Promise<T> {
  try {
    return await work();
  } catch (error) {
    const { code, message, appCode } = importCallableCode(error);
    throw new HttpsError(code, message, { appCode });
  }
}
const runtimes = () => ({ identity: realRuntime(), imports: realImportDeps() });

export const imports = {
  start: onCall(options, (req) =>
    importing(() => importsStart(req.auth?.rawToken, req.data, runtimes())),
  ),
  issues: onCall(options, (req) =>
    importing(() => importsIssues(req.auth?.rawToken, req.data, runtimes())),
  ),
  fix: onCall(options, (req) =>
    importing(() => importsFix(req.auth?.rawToken, req.data, runtimes())),
  ),
  commit: onCall(options, (req) =>
    importing(() => importsCommit(req.auth?.rawToken, req.data, runtimes())),
  ),
  previewRemovals: onCall(options, (req) =>
    importing(() => importsPreviewRemovals(req.auth?.rawToken, req.data, runtimes())),
  ),
  reinstate: onCall(options, (req) =>
    importing(() => importsReinstate(req.auth?.rawToken, req.data, runtimes())),
  ),
};
