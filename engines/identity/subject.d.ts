import type { SignInEvent } from './signin';
import type { OrgDoc } from './types';
/**
 * The stable SSO subject, or undefined when the sign-in is not exactly through the organization's
 * configured provider or that provider released no subject. The subject is namespaced by the
 * configured attribute, so a value from another source can never match.
 */
export declare function subjectOf(org: OrgDoc, event: SignInEvent): string | undefined;
