import { HttpsError, onCall } from 'firebase-functions/v2/https';
import type { BlockingFunction } from 'firebase-functions/v1';
import type { AuthBlockingEvent } from 'firebase-functions/v2/identity';
import { beforeEmailSent } from 'firebase-functions/v2/identity';
import { defineSecret } from 'firebase-functions/params';
import { callableCode } from './identity-handlers';
import {
  trialAcknowledge,
  trialAddClass,
  trialAdminAdd,
  trialAdminGateDate,
  trialAdminList,
  trialAdminRemove,
  trialAdminSetRoles,
} from './trial-handlers';
import { trialEmailSend, trialSignIn, type TrialSignInRuntime } from './trial-signin-handlers';
import { runTrialErase, runTrialLapse } from './trial-jobs';
import { realRuntime } from './wiring';
import { getFirestore } from 'firebase-admin/firestore';
import { onSchedule } from 'firebase-functions/v2/scheduler';

export const trialPepper: ReturnType<typeof defineSecret> = defineSecret('TRIAL_LINK_PEPPER');

/** Identity Platform tenant ID of the trial; empty on projects that have no trial tenant. */
const trialTenantId = (): string => process.env['TRIAL_TENANT_ID'] ?? '';
const isTrialTenant = (id: string | null | undefined): boolean =>
  trialTenantId() !== '' && id === trialTenantId();

const trialRuntime = (): TrialSignInRuntime => ({
  runtime: realRuntime(),
  pepper: trialPepper.value(),
  tenantId: trialTenantId(),
  quartersEnv: process.env['QUARTERS_ENV'] ?? '',
  projectId: process.env['GCLOUD_PROJECT'] ?? '',
});

async function guard<T>(work: () => Promise<T>): Promise<T> {
  try {
    return await work();
  } catch (error) {
    const { code, message, appCode } = callableCode(error);
    throw new HttpsError(code, message, { appCode });
  }
}

/** Session claims for a trial-tenant sign-in, or undefined when the event is not for the trial tenant. */
export async function trialSignInClaims(event: AuthBlockingEvent) {
  if (!isTrialTenant(event.data?.tenantId)) return undefined;
  const profile = (event.additionalUserInfo?.profile ?? {}) as Record<string, unknown>;
  const decision = await trialSignIn(
    {
      tenantId: event.data?.tenantId ?? '',
      authUid: event.data?.uid ?? '',
      signInMethod: event.credential?.signInMethod ?? '',
      email: event.data?.email,
      emailVerified: event.data?.emailVerified === true,
      microsoftTid: profile['tid'],
      secondFactorEnrolled: (event.data?.multiFactor?.enrolledFactors?.length ?? 0) > 0,
    },
    trialRuntime(),
  );
  return decision.claims;
}

/** Runs before Firebase sends a sign-in link: no email goes to an unlisted address (R-SEC-063). */
export const beforeEmail: BlockingFunction = beforeEmailSent({ secrets: [trialPepper] }, (event) =>
  guard(() =>
    trialEmailSend(
      {
        emailType: event.emailType ?? '',
        email: event.data?.email,
        tenantId: event.data?.tenantId,
      },
      trialRuntime(),
    ),
  ),
);

const options = { enforceAppCheck: true };
const ownerOptions = { enforceAppCheck: true, secrets: [trialPepper] };
const cfg = () => ({ pepper: trialPepper.value() });

export const trial = {
  addClass: onCall(options, (req) =>
    guard(() => trialAddClass(req.auth?.rawToken, req.data, realRuntime())),
  ),
  acknowledge: onCall(options, (req) =>
    guard(() => trialAcknowledge(req.auth?.rawToken, req.data, realRuntime())),
  ),
};

export const trialAdmin = {
  add: onCall(ownerOptions, (req) =>
    guard(() => trialAdminAdd(req.auth?.rawToken, req.data, realRuntime(), cfg())),
  ),
  remove: onCall(ownerOptions, (req) =>
    guard(() => trialAdminRemove(req.auth?.rawToken, req.data, realRuntime(), cfg())),
  ),
  list: onCall(options, (req) =>
    guard(() => trialAdminList(req.auth?.rawToken, req.data, realRuntime())),
  ),
  setRoles: onCall(ownerOptions, (req) =>
    guard(() => trialAdminSetRoles(req.auth?.rawToken, req.data, realRuntime(), cfg())),
  ),
  setGateDate: onCall(options, (req) =>
    guard(() => trialAdminGateDate(req.auth?.rawToken, req.data, realRuntime())),
  ),
};

/** Daily, 03:10 Pacific: unagreed invites lapse at 14 days, then queued erases run (R-ACC-022). */
export const trialDaily = onSchedule(
  { schedule: '10 3 * * *', timeZone: 'America/Los_Angeles', secrets: [trialPepper] },
  async () => {
    const rt = realRuntime();
    await runTrialLapse(rt, cfg());
    const db = getFirestore();
    await runTrialErase(rt, {
      deletePersonTree: (orgId, pid) => db.recursiveDelete(db.doc(`orgs/${orgId}/people/${pid}`)),
    });
  },
);
