import type { Session } from './session';

/** `tester`: the trial's sign-in tenant. `owner`: the project-level sign-in for `#/owner/trial`. */
export type LinkScope = 'tester' | 'owner';

/** The second step when a phone code is on the account (R-ACC-020; the owner always has one). */
export interface PhoneStep {
  readonly kind: 'phone';
  /** The masked number the code goes to, as the sign-in provider shows it. */
  readonly hint: string;
  readonly sendCode: () => Promise<void>;
  readonly confirm: (code: string) => Promise<Session>;
}

export type FinishResult = { readonly kind: 'done'; readonly session: Session } | PhoneStep;

/** Adds a phone number as a second factor for a host or coordinator ("Set up your phone code"). */
export interface PhoneSetupPort {
  readonly sendCode: (phoneNumber: string) => Promise<void>;
  readonly confirm: (code: string) => Promise<void>;
}

/**
 * Passwordless sign-in by a link sent to an @sdsu.edu address (T2-017 §1). The address is never
 * stored: the person types it again on the page the link opens (checklist 49).
 */
export interface EmailLinkPort {
  /** Throws `SignInError` (WRONG_ACCOUNT, RATE_LIMITED, FAILED, ...). */
  readonly send: (email: string, scope: LinkScope) => Promise<void>;
  /** True when this address is a sign-in link of ours. */
  readonly isFinishLink: (href: string) => boolean;
  readonly finish: (email: string, href: string, scope: LinkScope) => Promise<FinishResult>;
  readonly phoneSetup: PhoneSetupPort;
}

/** The page a sign-in link opens, and where each scope returns to after sign-in. */
export const FINISH_HASH = '#/signin/finish';
export const OWNER_HASH = '#/owner/trial';

/** Seconds before a link may be sent again (the countdown on "Check your SDSU inbox"). */
export const RESEND_SECONDS = 60;

/** Whole seconds left on the resend countdown (never negative). */
// @rule R-SEC-064
export function resendLeft(sentAt: number, now: number): number {
  return Math.max(0, RESEND_SECONDS - Math.floor((now - sentAt) / 1000));
}
