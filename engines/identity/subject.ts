import type { SignInEvent } from './signin';
import type { OrgDoc } from './types';

/**
 * The stable SSO subject, or undefined when the sign-in is not exactly through the organization's
 * configured provider or that provider released no subject. The subject is namespaced by the
 * configured attribute, so a value from another source can never match.
 */
// @rule R-SEC-004
export function subjectOf(org: OrgDoc, event: SignInEvent): string | undefined {
  if (org.ssoProviderId === '' || event.signInProviderId !== org.ssoProviderId) return undefined;
  const attribute = org.ssoSubjectAttribute;
  const raw =
    attribute === 'persistent_name_id'
      ? event.providers.find((p) => p.providerId === org.ssoProviderId)?.uid
      : event.attributes?.[attribute];
  const value = typeof raw === 'string' ? raw.trim() : '';
  return value === '' || value.length > 256 ? undefined : `${attribute}:${value}`;
}
