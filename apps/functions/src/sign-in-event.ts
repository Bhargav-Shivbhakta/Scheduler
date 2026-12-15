import type { SignInEvent } from '@scheduler/engine-identity';

/** The parts of the Identity Platform blocking event that matter, as plain data. */
export interface RawSignIn {
  readonly tenantId?: string;
  readonly uid: string;
  readonly email?: string;
  /** Provider user ID of the SAML/OIDC provider: the persistent NameID or OIDC subject. */
  readonly providerUid?: string;
  /** SAML attributes or OIDC claims, when the provider released them. */
  readonly attributes?: Readonly<Record<string, unknown>>;
}

const EPPN_KEYS = ['eduPersonPrincipalName', 'urn:oid:1.3.6.1.4.1.5923.1.1.1.6'];

/** Prefers eduPersonPrincipalName when released, else the provider's persistent identifier. */
export function toSignInEvent(raw: RawSignIn): SignInEvent {
  const eppn = EPPN_KEYS.map((k) => raw.attributes?.[k]).find(
    (v) => typeof v === 'string' && v !== '',
  );
  const subject =
    typeof eppn === 'string'
      ? { kind: 'eppn' as const, value: eppn }
      : { kind: 'persistent_name_id' as const, value: raw.providerUid ?? '' };
  return { tenantId: raw.tenantId ?? '', authUid: raw.uid, subject, email: raw.email ?? '' };
}
