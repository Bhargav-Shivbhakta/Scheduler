import { HttpsError, onCall } from 'firebase-functions/v2/https';
import type { BlockingFunction } from 'firebase-functions/v1';
import { beforeUserSignedIn } from 'firebase-functions/v2/identity';
import {
  adminsAppoint,
  callableCode,
  orgAdminsGrant,
  orgAdminsRevoke,
  orgsActivate,
  signIn,
  unitsCreate,
} from './identity-handlers';
import { pingHandler } from './ping';
import { toSignInEvent } from './sign-in-event';
import { realRuntime } from './wiring';

export const ping = onCall(() => pingHandler());

/** Maps an engine error to an HttpsError; the message is a plain sentence, never a token. */
async function guard<T>(work: () => Promise<T>): Promise<T> {
  try {
    return await work();
  } catch (error) {
    const { code, message, appCode } = callableCode(error);
    throw new HttpsError(code, message, { appCode });
  }
}

// Callables require App Check (R-SEC-016). Deployed names: units-create, admins-appoint.
const options = { enforceAppCheck: true } as const;

export const units = {
  create: onCall(options, (req) =>
    guard(() => unitsCreate(req.auth?.rawToken, req.data, realRuntime())),
  ),
};

export const admins = {
  appoint: onCall(options, (req) =>
    guard(() => adminsAppoint(req.auth?.rawToken, req.data, realRuntime())),
  ),
};

export const orgs = {
  activate: onCall(options, (req) =>
    guard(() => orgsActivate(req.auth?.rawToken, req.data, realRuntime())),
  ),
};

export const orgAdmins = {
  grant: onCall(options, (req) =>
    guard(() => orgAdminsGrant(req.auth?.rawToken, req.data, realRuntime())),
  ),
  revoke: onCall(options, (req) =>
    guard(() => orgAdminsRevoke(req.auth?.rawToken, req.data, realRuntime())),
  ),
};

/** Blocking sign-in: denies anyone without an active roster record (R-ACC-010). */
export const beforeSignIn: BlockingFunction = beforeUserSignedIn(async (event) => {
  const info = event.additionalUserInfo;
  const raw = {
    tenantId: event.data?.tenantId,
    uid: event.data?.uid ?? '',
    signInProviderId: info?.providerId,
    providerData: event.data?.providerData?.map((p) => ({ providerId: p.providerId, uid: p.uid })),
    attributes: info?.profile as Record<string, unknown> | undefined,
    secondFactor: event.data?.multiFactor?.enrolledFactors?.[0]?.factorId,
  };
  const decision = await guard(() => signIn(toSignInEvent(raw), realRuntime()));
  return { sessionClaims: decision.claims };
});
