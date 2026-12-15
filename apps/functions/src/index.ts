import { HttpsError, onCall } from 'firebase-functions/v2/https';
import type { BlockingFunction } from 'firebase-functions/v1';
import { beforeUserSignedIn } from 'firebase-functions/v2/identity';
import { adminsAppoint, callableCode, signIn, unitsCreate } from './identity-handlers';
import { pingHandler } from './ping';
import { toSignInEvent } from './sign-in-event';
import { realRuntime } from './wiring';

export const ping = onCall(() => pingHandler());

/** Maps an engine error to an HttpsError; the message is a plain sentence, never a token. */
async function guard<T>(work: () => Promise<T>): Promise<T> {
  try {
    return await work();
  } catch (error) {
    const { code, message } = callableCode(error);
    throw new HttpsError(code, message);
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

/** Blocking sign-in: denies anyone without an active roster record (R-ACC-010). */
export const beforeSignIn: BlockingFunction = beforeUserSignedIn(async (event) => {
  const raw = {
    tenantId: event.data?.tenantId ?? undefined,
    uid: event.data?.uid ?? '',
    email: event.data?.email,
    providerUid: event.data?.providerData?.[0]?.uid,
    attributes: event.additionalUserInfo?.profile as Record<string, unknown> | undefined,
  };
  const decision = await guard(() => signIn(toSignInEvent(raw), realRuntime()));
  return { sessionClaims: decision.claims };
});
