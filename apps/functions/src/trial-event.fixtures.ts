import type { AuthBlockingEvent } from 'firebase-functions/v2/identity';

/**
 * Blocking-function events in the exact shape firebase-functions 6 hands a v2 handler:
 * `{ ...parseAuthEventContext(jwt), data: parseAuthUserRecord(jwt.user_record) }`. For an email
 * link `parseAuthCredential` returns null (no `sign_in_attributes` or OAuth tokens), the
 * `eventType` carries the method as a suffix, and `additionalUserInfo.providerId` is `password`.
 * Copied from `node_modules/firebase-functions/lib/common/providers/identity.js`.
 */
const BASE = 'providers/cloud.auth/eventTypes/user.beforeSignIn';
const context = {
  locale: 'en',
  ipAddress: '203.0.113.9',
  userAgent: 'Mozilla/5.0',
  eventId: 'ev-1',
  eventType: BASE,
  authType: 'UNAUTHENTICATED',
  resource: { service: 'identitytoolkit.googleapis.com', name: 'projects/scheduler-9f248' },
  timestamp: 'Thu, 17 Dec 2026 21:00:00 GMT',
  additionalUserInfo: {
    providerId: 'password',
    profile: undefined,
    username: undefined,
    isNewUser: false,
    recaptchaScore: undefined,
    email: 'tester@sdsu.edu',
    phoneNumber: undefined,
  },
  credential: null,
  params: {},
};
const user = (extra: object = {}) => ({
  uid: 'uid-1',
  email: 'tester@sdsu.edu',
  emailVerified: true,
  tenantId: 'sdsu-trial',
  disabled: false,
  metadata: { creationTime: 'x', lastSignInTime: 'x' },
  providerData: [],
  multiFactor: undefined,
  ...extra,
});

/** A real email-link sign-in in the trial tenant: `credential` is null. */
export function emailLinkEvent(extra: Partial<AuthBlockingEvent> = {}): AuthBlockingEvent {
  return { ...context, eventType: `${BASE}:emailLink`, data: user(), ...extra } as never;
}

/** A real Microsoft sign-in: the method is `microsoft.com` and `profile.tid` is the Entra tenant. */
export function microsoftEvent(tid: string): AuthBlockingEvent {
  const credential = {
    claims: undefined,
    idToken: 'id',
    accessToken: 'at',
    refreshToken: undefined,
    expirationTime: undefined,
    secret: undefined,
    providerId: 'microsoft.com',
    signInMethod: 'microsoft.com',
  };
  return {
    ...context,
    eventType: `${BASE}:microsoft.com`,
    credential,
    additionalUserInfo: {
      ...context.additionalUserInfo,
      providerId: 'microsoft.com',
      profile: { tid },
    },
    data: user(),
  } as never;
}

/** A password sign-in, which the trial refuses. */
export const passwordEvent = (): AuthBlockingEvent =>
  ({ ...context, eventType: `${BASE}:password`, data: user() }) as never;

/**
 * A real project-level (no tenant) email-link sign-in: the user record has no `tenantId` at all
 * (`parseAuthUserRecord` leaves it undefined), as for the platform owner.
 */
export function ownerEmailLinkEvent(
  email = 'owner.me@sdsu.edu',
  uid = 'owner-uid',
): AuthBlockingEvent {
  const { tenantId: _none, ...rest } = user({ email, uid });
  void _none;
  return {
    ...context,
    eventType: `${BASE}:emailLink`,
    additionalUserInfo: { ...context.additionalUserInfo, email },
    data: rest,
  } as never;
}
