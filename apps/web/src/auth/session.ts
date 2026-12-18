import type { Role } from '../api/types-host';
import type { EmailLinkPort } from './email-link';

export type ThemeId = 'default' | 'sdsu';
export type Mode = 'light' | 'dark';

export interface Session {
  readonly orgName: string;
  readonly themeId: ThemeId;
  readonly timeZone: string;
  /** What this person may open. Never empty. A person with both sees a role switcher (T-69). */
  readonly roles: readonly Role[];
  readonly startedAt: number;
  readonly lastActiveAt: number;
  /** Inactivity and total limits come from the organization (default 12 hours and 7 days). */
  readonly inactivityMs: number;
  readonly maxMs: number;
  /** True for a trial org: every screen then shows the trial banner (T2-017). */
  readonly trial?: boolean;
}

export const DEFAULT_INACTIVITY_MS = 12 * 3_600_000;
export const DEFAULT_MAX_MS = 7 * 86_400_000;

export type SessionStatus = 'active' | 'inactive' | 'expired';

/** Whether a session is still usable at `now`. At exactly the limit it has ended. */
export function sessionStatus(session: Session, now: number): SessionStatus {
  if (now - session.startedAt >= session.maxMs) return 'expired';
  if (now - session.lastActiveAt >= session.inactivityMs) return 'inactive';
  return 'active';
}

/**
 * Why sign-in did not finish. `NOT_ON_ROSTER` is the one answer for every university account that
 * is not on an active roster, and `WRONG_ACCOUNT` for any non-university account (P-44). Neither
 * says anything about who else is or is not on a roster.
 */
export type SignInFailure =
  | 'NOT_ON_ROSTER'
  | 'WRONG_ACCOUNT'
  | 'ORG_INACTIVE'
  | 'LINK_EXPIRED'
  | 'ADDRESS_MISMATCH'
  | 'RATE_LIMITED'
  | 'FAILED';

export class SignInError extends Error {
  readonly failure: SignInFailure;
  constructor(failure: SignInFailure) {
    super(failure);
    this.name = 'SignInError';
    this.failure = failure;
  }
}

/** The sign-in provider. The real one wraps the university's SSO through Identity. */
export interface AuthPort {
  /** Email-link sign-in and the phone code; present on the real (trial) sign-in only. */
  readonly emailLink?: EmailLinkPort;
  current(): Session | null;
  signIn(): Promise<Session>;
  signOut(): void;
  touch(now: number): void;
  /** A short-lived bearer token for callables. Never logged, never stored by screens. */
  token(): Promise<string>;
}

/** The themes the design system defines: product default, plus one per university. */
// @rule R-UX-012
export function themeFor(themeId: ThemeId, mode: Mode): string {
  if (themeId === 'sdsu') return mode === 'dark' ? 'sdsu-dark' : 'sdsu-light';
  return mode;
}
