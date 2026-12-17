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

export interface MockAuthConfig {
  readonly themeId?: ThemeId;
  readonly signInFails?: SignInFailure;
  readonly storage?: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
  readonly now?: () => number;
}

/** A stand-in for the university sign-in, used while no real Identity provider is wired. */
export function createMockAuth(config: MockAuthConfig = {}): AuthPort {
  const store = config.storage ?? window.sessionStorage;
  const now = config.now ?? Date.now;
  const read = (): Session | null => {
    const raw = store.getItem(KEY);
    return raw === null ? null : (JSON.parse(raw) as Session);
  };
  const write = (s: Session) => store.setItem(KEY, JSON.stringify(s));
  return {
    current: read,
    async signIn() {
      if (config.signInFails !== undefined) throw new SignInError(config.signInFails);
      const themeId = config.themeId ?? 'sdsu';
      const session: Session = {
        orgName: themeId === 'sdsu' ? 'San Diego State University' : 'Example University',
        themeId,
        timeZone: 'America/Los_Angeles',
        startedAt: now(),
        lastActiveAt: now(),
        inactivityMs: DEFAULT_INACTIVITY_MS,
        maxMs: DEFAULT_MAX_MS,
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
