import { HttpsError, onCall } from 'firebase-functions/v2/https';
import { onSchedule } from 'firebase-functions/v2/scheduler';
import {
  importCallableCode,
  importsCommit,
  importsFix,
  importsIssues,
  importsPreviewHosts,
  importsPreviewRemovals,
  importsReinstate,
  importsStart,
  importsUploadUrl,
} from './import-handlers';
import {
  DUE_REMOVALS_SCHEDULE,
  HOLD_SYNC_SCHEDULE,
  IMPORT_SWEEP_SCHEDULE,
  runDueRemovals,
  runHoldSync,
  runImportSweep,
} from './import-jobs';
import { realDueSource, realImportDeps, realJobQuery } from './import-wiring';
import { realRuntime } from './wiring';
import { trialPepper } from './trial-pepper';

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
  commit: onCall({ ...options, secrets: [trialPepper] }, (req) =>
    importing(() => importsCommit(req.auth?.rawToken, req.data, runtimes())),
  ),
  previewRemovals: onCall(options, (req) =>
    importing(() => importsPreviewRemovals(req.auth?.rawToken, req.data, runtimes())),
  ),
  previewHosts: onCall(options, (req) =>
    importing(() => importsPreviewHosts(req.auth?.rawToken, req.data, runtimes())),
  ),
  uploadUrl: onCall(options, (req) =>
    importing(() => importsUploadUrl(req.auth?.rawToken, req.data, runtimes())),
  ),
  reinstate: onCall({ ...options, secrets: [trialPepper] }, (req) =>
    importing(() => importsReinstate(req.auth?.rawToken, req.data, runtimes())),
  ),
};

/** Deletes abandoned imports and left-over raw files; skips organizations whose holds can't be read. */
export const importSweep = onSchedule(
  { schedule: IMPORT_SWEEP_SCHEDULE, secrets: [trialPepper] },
  async () => {
    await runImportSweep(realImportDeps(), realJobQuery(), new Date());
  },
);

/** Finishes roster removals that waited for their term to start (T-46). */
export const importDueRemovals = onSchedule(DUE_REMOVALS_SCHEDULE, async () => {
  await runDueRemovals(realImportDeps(), realDueSource(), new Date());
});

/** Holds raw import files that a legal hold covers, and releases the ones it no longer covers. */
export const importObjectHolds = onSchedule(HOLD_SYNC_SCHEDULE, async () => {
  await runHoldSync(realImportDeps(), new Date());
});
