import { HttpsError, onCall } from 'firebase-functions/v2/https';
import { onSchedule } from 'firebase-functions/v2/scheduler';
import { runDueOrgs } from '@scheduler/engine-health';
import { wiredChecks } from './health-checks';
import { healthAttention, healthCallableCode } from './health-handlers';
import { firestoreOrgSource, holdsReadable, realHealthRuntime } from './health-wiring';
import { realRuntime } from './wiring';

const options = { enforceAppCheck: true } as const;

/** Deployed name: health-attention. The call log holds its name, code and duration only. */
export const health = {
  attention: onCall(options, async (req) => {
    try {
      return await healthAttention(req.auth?.rawToken, req.data, {
        identity: realRuntime(),
        health: realHealthRuntime(),
      });
    } catch (error) {
      const { code, message, appCode } = healthCallableCode(error);
      throw new HttpsError(code, message, { appCode });
    }
  }),
};

/** Alerts go to the log with a fixed message and counts only; ops filters on "health.". */
const log = (message: string, detail: Readonly<Record<string, string | number>>): void =>
  console.error(JSON.stringify({ alert: message, ...detail }));

/**
 * Every 15 minutes: each organization whose 02:00 (its own zone) has come and that has no run for
 * its local date starts one, catches up until 06:00, then alerts (R-HLT-001). One run lasts at
 * most 50 minutes, so the function may run up to an hour.
 */
export const healthCheckTick = onSchedule(
  { schedule: 'every 15 minutes', timeoutSeconds: 3600, memory: '512MiB' },
  async () => {
    const out = await runDueOrgs({
      runtime: realHealthRuntime(),
      orgs: firestoreOrgSource(),
      checks: wiredChecks(),
      log,
      holdsReadable: holdsReadable(),
      now: () => new Date(),
    });
    console.log(JSON.stringify({ message: 'health tick', ...out }));
  },
);
