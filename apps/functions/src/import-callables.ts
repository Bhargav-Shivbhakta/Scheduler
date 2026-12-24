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
import { coordReads } from './coord-functions';
import { realRuntime } from './wiring';
import { type Binding, UNBOUND, withOwnerPepper } from './pepper-bound';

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
const runtimes = (b: Binding) => ({ identity: realRuntime(b), imports: realImportDeps(b) });
/** `commit` and `reinstate` write people, so they check the owner list: they bind the pepper. */
const grant = withOwnerPepper(options);

export const imports = {
  get: coordReads.importsGet,
  start: onCall(options, (req) =>
    importing(() => importsStart(req.auth?.rawToken, req.data, runtimes(UNBOUND))),
  ),
  issues: onCall(options, (req) =>
    importing(() => importsIssues(req.auth?.rawToken, req.data, runtimes(UNBOUND))),
  ),
  fix: onCall(options, (req) =>
    importing(() => importsFix(req.auth?.rawToken, req.data, runtimes(UNBOUND))),
  ),
  commit: onCall(grant.options, (req) =>
    importing(() => importsCommit(req.auth?.rawToken, req.data, runtimes(grant.bound))),
  ),
  previewRemovals: onCall(options, (req) =>
    importing(() => importsPreviewRemovals(req.auth?.rawToken, req.data, runtimes(UNBOUND))),
  ),
  previewHosts: onCall(options, (req) =>
    importing(() => importsPreviewHosts(req.auth?.rawToken, req.data, runtimes(UNBOUND))),
  ),
  uploadUrl: onCall(options, (req) =>
    importing(() => importsUploadUrl(req.auth?.rawToken, req.data, runtimes(UNBOUND))),
  ),
  reinstate: onCall(grant.options, (req) =>
    importing(() => importsReinstate(req.auth?.rawToken, req.data, runtimes(grant.bound))),
  ),
};

/** Deletes abandoned imports and left-over raw files; skips organizations whose holds can't be read. */
const sweep = withOwnerPepper({ schedule: IMPORT_SWEEP_SCHEDULE });
export const importSweep = onSchedule(sweep.options, async () => {
  await runImportSweep(realImportDeps(sweep.bound), realJobQuery(), new Date());
});

/** Finishes roster removals that waited for their term to start (T-46). */
export const importDueRemovals = onSchedule(DUE_REMOVALS_SCHEDULE, async () => {
  await runDueRemovals(realImportDeps(UNBOUND), realDueSource(), new Date());
});

/** Holds raw import files that a legal hold covers, and releases the ones it no longer covers. */
export const importObjectHolds = onSchedule(HOLD_SYNC_SCHEDULE, async () => {
  await runHoldSync(realImportDeps(UNBOUND), new Date());
});
