import type { Role } from '../api/types-host';
import { createMockEmailLink, type MockLinkConfig } from './mock-email-link';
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
  /** The account that signs in through the university. Default: the rostered one. */
  readonly account?: string;
  readonly themeId?: ThemeId;
  /** What the signed-in person may open. Default: an ISA only. */
  readonly roles?: readonly Role[];
  readonly signInFails?: SignInFailure;
  readonly storage?: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
  readonly now?: () => number;
  /** The trial's sign-in: an email link instead of the university button (`mockTrial=1`). */
  readonly trial?: MockLinkConfig;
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
function sessionAt(
  now: number,
  orgName: string,
  themeId: ThemeId,
  trial: boolean,
  roles: readonly Role[],
): Session {
  return {
    orgName,
    themeId,
    timeZone: 'America/Los_Angeles',
    roles,
    startedAt: now,
    lastActiveAt: now,
    inactivityMs: DEFAULT_INACTIVITY_MS,
    maxMs: DEFAULT_MAX_MS,
    ...(trial ? { trial: true } : {}),
  };
}

export function createMockAuth(config: MockAuthConfig = {}): AuthPort {
  const store = config.storage ?? memoryStore();
  const now = config.now ?? Date.now;
  const read = (): Session | null => {
    const raw = store.getItem(KEY);
    return raw === null ? null : (JSON.parse(raw) as Session);
  };
  const write = (s: Session) => store.setItem(KEY, JSON.stringify(s));
  const startTrial = (): Session => {
    const s = sessionAt(now(), 'SDSU (trial)', 'sdsu', true, config.roles ?? ['worker']);
    write(s);
    return s;
  };
  const emailLink =
    config.trial === undefined ? {} : { emailLink: createMockEmailLink(startTrial, config.trial) };
  return {
    ...emailLink,
    current: read,
    async signIn() {
      const account = config.account ?? MOCK_ROSTERED_ACCOUNT;
      const refused = config.signInFails ?? accountFailure(account);
      if (refused !== undefined) throw new SignInError(refused);
      const themeId = config.themeId ?? 'sdsu';
      const name = themeId === 'sdsu' ? 'San Diego State University' : 'Example University';
      const session = sessionAt(now(), name, themeId, false, config.roles ?? ['worker']);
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
