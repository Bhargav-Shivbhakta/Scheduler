import { HttpsError, onCall } from 'firebase-functions/v2/https';
import type { BlockingFunction } from 'firebase-functions/v1';
import type { AuthBlockingEvent } from 'firebase-functions/v2/identity';
import { beforeEmailSent } from 'firebase-functions/v2/identity';
import { trialPepper } from './trial-pepper';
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
import type { TrialSignInEvent } from '@scheduler/engine-identity';
import {
  ownerSignIn,
  trialEmailSend,
  trialSignIn,
  type TrialSignInRuntime,
} from './trial-signin-handlers';
import { createTrialErasePort } from './trial-erase-port';
import { logger } from 'firebase-functions';
import { runTrialAlerts, runTrialErase, runTrialLapse } from './trial-jobs';
import { realRuntime } from './wiring';
import { UNBOUND, withOwnerPepper } from './pepper-bound';
import { getFirestore } from 'firebase-admin/firestore';
import { onSchedule } from 'firebase-functions/v2/scheduler';

export { trialPepper };

/** Identity Platform tenant ID of the trial; empty on projects that have no trial tenant. */
const trialTenantId = (): string => process.env['TRIAL_TENANT_ID'] ?? '';
const isTrialTenant = (id: string | null | undefined): boolean =>
  trialTenantId() !== '' && id === trialTenantId();

const trialRuntime = (): TrialSignInRuntime => ({
  runtime: realRuntime(UNBOUND),
  pepper: trialPepper.value(),
  tenantId: trialTenantId(),
  quartersEnv: process.env['QUARTERS_ENV'] ?? '',
  projectId: process.env['GCLOUD_PROJECT'] ?? '',
  orgId: process.env['TRIAL_ORG_ID'] ?? '',
});

async function guard<T>(work: () => Promise<T>): Promise<T> {
  try {
    return await work();
  } catch (error) {
    const { code, message, appCode } = callableCode(error);
    throw new HttpsError(code, message, { appCode });
  }
}

/**
 * The sign-in method of a blocking event is the suffix of its event type
 * (`...user.beforeSignIn:emailLink`, `...:microsoft.com`). `credential` is null for an email link
 * (firebase-functions `parseAuthCredential`), so it must never be read for the method.
 */
export function signInMethodOf(event: Pick<AuthBlockingEvent, 'eventType'>): string {
  const at = event.eventType.indexOf(':');
  return at < 0 ? '' : event.eventType.slice(at + 1);
}

/** The trial sign-in input from a real blocking event. */
export function trialEventOf(event: AuthBlockingEvent): TrialSignInEvent {
  const profile = (event.additionalUserInfo?.profile ?? {}) as Record<string, unknown>;
  return {
    tenantId: event.data?.tenantId ?? '',
    authUid: event.data?.uid ?? '',
    signInMethod: signInMethodOf(event),
    email: event.data?.email,
    emailVerified: event.data?.emailVerified === true,
    microsoftTid: profile['tid'],
  };
}

const noTenant = (id: string | null | undefined): boolean =>
  id === undefined || id === null || id === '';

/** Claims for a project-level sign-in: the platform owner only; undefined for any tenant sign-in. */
export async function ownerSignInClaims(event: AuthBlockingEvent) {
  // Only where a trial is configured, and only for an email link: other project-level sign-ins
  // (a university's own SAML) go on to the ordinary sign-in unchanged.
  const emailLink = signInMethodOf(event) === 'emailLink';
  if (trialTenantId() === '' || !noTenant(event.data?.tenantId) || !emailLink) return undefined;
  const base = trialEventOf(event);
  const out = await ownerSignIn({ ...base, tenantId: event.data?.tenantId }, trialRuntime());
  return out.claims;
}

/** Session claims for a trial-tenant sign-in, or undefined when the event is not for the trial tenant. */
export async function trialSignInClaims(event: AuthBlockingEvent) {
  if (!isTrialTenant(event.data?.tenantId)) return undefined;
  return (await trialSignIn(trialEventOf(event), trialRuntime())).claims;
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
const owner = withOwnerPepper(options);
const cfg = () => ({ pepper: trialPepper.value() });

export const trial = {
  addClass: onCall(options, (req) =>
    guard(() => trialAddClass(req.auth?.rawToken, req.data, realRuntime(UNBOUND))),
  ),
  acknowledge: onCall(options, (req) =>
    guard(() => trialAcknowledge(req.auth?.rawToken, req.data, realRuntime(UNBOUND))),
  ),
};

export const trialAdmin = {
  add: onCall(owner.options, (req) =>
    guard(() => trialAdminAdd(req.auth?.rawToken, req.data, realRuntime(owner.bound), cfg())),
  ),
  remove: onCall(owner.options, (req) =>
    guard(() => trialAdminRemove(req.auth?.rawToken, req.data, realRuntime(owner.bound), cfg())),
  ),
  list: onCall(options, (req) =>
    guard(() => trialAdminList(req.auth?.rawToken, req.data, realRuntime(UNBOUND))),
  ),
  setRoles: onCall(owner.options, (req) =>
    guard(() => trialAdminSetRoles(req.auth?.rawToken, req.data, realRuntime(owner.bound), cfg())),
  ),
  setGateDate: onCall(options, (req) =>
    guard(() => trialAdminGateDate(req.auth?.rawToken, req.data, realRuntime(UNBOUND))),
  ),
};

/** Daily, 03:10 Pacific: unagreed invites lapse at 14 days, then queued erases run (R-ACC-022). */
export const trialDaily = onSchedule(
  { schedule: '10 3 * * *', timeZone: 'America/Los_Angeles', secrets: [trialPepper] },
  async () => {
    const rt = realRuntime(UNBOUND);
    await runTrialLapse(rt, cfg());
    const erased = await runTrialErase(rt, createTrialErasePort(getFirestore(), trialTenantId()));
    await runTrialAlerts(rt, erased, (m, d) => logger.error(m, d));
  },
);
