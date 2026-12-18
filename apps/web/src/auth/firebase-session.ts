import { DEFAULT_INACTIVITY_MS, DEFAULT_MAX_MS, type Session } from './session';
import type { Role } from '../api/types-host';
import type { FirebaseWebConfig } from './firebase-config';

/** The ID-token fields the session needs. The browser never trusts them for access: the server checks. */
export interface TokenInfo {
  /** Sign-in time, seconds since 1970 (`auth_time`). */
  readonly authTime: number;
  /** The roles the ID token carries; a token with none is an ISA only. The server checks again. */
  readonly roles?: readonly Role[];
}

/**
 * The client session for a signed-in tester. The 12-hour idle and 7-day limits count from the
 * sign-in itself, so a refreshed ID token never extends them (SI-11).
 */
export function sessionOf(info: TokenInfo, config: FirebaseWebConfig, now: number): Session {
  const started = Math.min(now, info.authTime * 1000);
  return {
    orgName: config.orgName,
    themeId: 'sdsu',
    timeZone: config.timeZone,
    roles: info.roles !== undefined && info.roles.length > 0 ? info.roles : ['worker'],
    startedAt: started,
    lastActiveAt: now,
    inactivityMs: DEFAULT_INACTIVITY_MS,
    maxMs: DEFAULT_MAX_MS,
    trial: true,
  };
}
