import type { SignInEvent } from '@scheduler/engine-identity';
import type { AuthBlockingEvent } from 'firebase-functions/v2/identity';

/** The parts of the Identity Platform blocking event that matter, as plain data. */
export interface RawSignIn {
  readonly tenantId?: string | null;
  readonly uid: string;
  /** The provider the user signed in with, e.g. `saml.alpha-idp` or `password`. */
  readonly signInProviderId?: string;
  readonly providerData?: readonly { providerId: string; uid: string }[];
  /** SAML attributes or OIDC claims released by the provider. */
  readonly attributes?: Readonly<Record<string, unknown>>;
}

const AMR = 'amr';

/** Normalises the blocking event; the engine decides what it accepts (R-SEC-004). */
export function toSignInEvent(raw: RawSignIn): SignInEvent {
  const attributes = raw.attributes ?? {};
  const email = attributes.email ?? attributes.mail;
  const amr = Array.isArray(attributes[AMR])
    ? (attributes[AMR] as unknown[]).map(String)
    : undefined;
  return {
    tenantId: raw.tenantId ?? '',
    authUid: raw.uid,
    signInProviderId: raw.signInProviderId ?? '',
    providers: raw.providerData ?? [],
    attributes,
    email: typeof email === 'string' ? email : '',
    amr,
  };
}

/** The plain-data view of a blocking sign-in event. */
export function rawSignInOf(event: AuthBlockingEvent): RawSignIn {
  const info = event.additionalUserInfo;
  return {
    tenantId: event.data?.tenantId,
    uid: event.data?.uid ?? '',
    signInProviderId: info?.providerId,
    providerData: event.data?.providerData?.map((p) => ({ providerId: p.providerId, uid: p.uid })),
    attributes: info?.profile as Record<string, unknown> | undefined,
  };
}
