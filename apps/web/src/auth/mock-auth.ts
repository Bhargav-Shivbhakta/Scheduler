import type { AdminSession } from '../api/types';
import {
  DEFAULT_INACTIVITY_MS,
  DEFAULT_MAX_MS,
  SignInError,
  type AuthPort,
  type Session,
  type SignInFailure,
  type ThemeId,
} from './session';

const KEY = 'scheduler.mock.session';

/** Generated addresses only. The mock identity provider knows one rostered account. */
export const MOCK_UNIVERSITY_DOMAIN = 'example.edu';
export const MOCK_ROSTERED_ACCOUNT = `isa@${MOCK_UNIVERSITY_DOMAIN}`;

/** The refusal for an account: the same answer for every account that is not on a roster. */
export function accountFailure(account: string): SignInFailure | undefined {
  const email = account.toLowerCase();
  if (!email.endsWith(`@${MOCK_UNIVERSITY_DOMAIN}`)) return 'WRONG_ACCOUNT';
  return email === MOCK_ROSTERED_ACCOUNT ? undefined : 'NOT_ON_ROSTER';
}

export interface MockAuthConfig {
  /** Roles, organization kind and departments of the signed-in person (coordinator and admin screens). */
  readonly admin?: AdminSession;
  /** The account that signs in through the university. Default: the rostered one. */
  readonly account?: string;
  readonly themeId?: ThemeId;
  readonly signInFails?: SignInFailure;
  readonly storage?: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
  readonly now?: () => number;
}

/** Session state lives in memory only: nothing about a session goes to web storage (checklist 42). */
function memoryStore(): Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> {
  const values = new Map<string, string>();
  return {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => void values.set(key, value),
    removeItem: (key) => void values.delete(key),
  };
}

/** A stand-in for the university sign-in, used while no real Identity provider is wired. */
export function createMockAuth(config: MockAuthConfig = {}): AuthPort {
  const store = config.storage ?? memoryStore();
  const now = config.now ?? Date.now;
  const read = (): Session | null => {
    const raw = store.getItem(KEY);
    return raw === null ? null : (JSON.parse(raw) as Session);
  };
  const write = (s: Session) => store.setItem(KEY, JSON.stringify(s));
  return {
    current: read,
    async signIn() {
      const account = config.account ?? MOCK_ROSTERED_ACCOUNT;
      const refused = config.signInFails ?? accountFailure(account);
      if (refused !== undefined) throw new SignInError(refused);
      const themeId = config.themeId ?? 'sdsu';
      const session: Session = {
        orgName: themeId === 'sdsu' ? 'San Diego State University' : 'Example University',
        themeId,
        timeZone: 'America/Los_Angeles',
        startedAt: now(),
        lastActiveAt: now(),
        inactivityMs: DEFAULT_INACTIVITY_MS,
        maxMs: DEFAULT_MAX_MS,
        ...(config.admin === undefined ? {} : { admin: config.admin }),
      };
      write(session);
      return session;
    },
    signOut: () => store.removeItem(KEY),
    touch(at) {
      const s = read();
      if (s !== null) write({ ...s, lastActiveAt: at });
    },
    token: () => Promise.resolve('mock-token'),
  };
}
