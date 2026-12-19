import { expect, it } from 'vitest';
import { createMockAuth } from './mock-auth';
import {
  DEFAULT_INACTIVITY_MS,
  DEFAULT_MAX_MS,
  SignInError,
  sessionStatus,
  themeFor,
  type Session,
} from './session';

const base: Session = {
  orgName: 'Example University',
  themeId: 'default',
  timeZone: 'America/Los_Angeles',
  startedAt: 1_000,
  lastActiveAt: 1_000,
  roles: ['worker'] as const,
  trial: false,
  inactivityMs: DEFAULT_INACTIVITY_MS,
  maxMs: DEFAULT_MAX_MS,
};

it('is active just before the inactivity limit and ended exactly at it', () => {
  expect(sessionStatus(base, 1_000 + DEFAULT_INACTIVITY_MS - 1)).toBe('active');
  expect(sessionStatus(base, 1_000 + DEFAULT_INACTIVITY_MS)).toBe('inactive');
});

it('ends at the total limit even when the person was active a moment ago', () => {
  const busy = { ...base, lastActiveAt: 1_000 + DEFAULT_MAX_MS - 5 };
  expect(sessionStatus(busy, 1_000 + DEFAULT_MAX_MS - 1)).toBe('active');
  expect(sessionStatus(busy, 1_000 + DEFAULT_MAX_MS)).toBe('expired');
});

it('uses the limits the organization set', () => {
  const short = { ...base, inactivityMs: 60_000 };
  expect(sessionStatus(short, 1_000 + 60_000)).toBe('inactive');
});

it('[R-UX-012] uses the product theme by default and one theme per university', () => {
  expect(themeFor('default', 'light')).toBe('light');
  expect(themeFor('default', 'dark')).toBe('dark');
  expect(themeFor('sdsu', 'light')).toBe('sdsu-light');
  expect(themeFor('sdsu', 'dark')).toBe('sdsu-dark');
});

const memory = () => {
  const data = new Map<string, string>();
  return {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
    removeItem: (k: string) => void data.delete(k),
  };
};

it('keeps a session until sign-out and records activity', async () => {
  let t = 5;
  const auth = createMockAuth({ storage: memory(), now: () => t });
  expect(auth.current()).toBeNull();
  const session = await auth.signIn();
  expect(session.startedAt).toBe(5);
  t = 99;
  auth.touch(t);
  expect(auth.current()?.lastActiveAt).toBe(99);
  auth.signOut();
  expect(auth.current()).toBeNull();
  auth.touch(100);
  expect(auth.current()).toBeNull();
});

it('refuses a person who is not on a roster with a typed failure', async () => {
  const auth = createMockAuth({ storage: memory(), signInFails: 'NOT_ON_ROSTER' });
  await expect(auth.signIn()).rejects.toBeInstanceOf(SignInError);
  expect(auth.current()).toBeNull();
  await expect(auth.token()).resolves.toBe('mock-token');
});
