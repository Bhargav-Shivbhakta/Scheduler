import { expect, it } from 'vitest';
import { canOpen, homeFor, isRole, lastRole, rememberRole, roleOfPath } from './role';

const store = () => {
  const m = new Map<string, string>();
  return {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
    all: () => [...m.entries()],
  };
};

it('[R-UX-067] a person starts at their only role, or the one used last, ISA when unknown', () => {
  expect(homeFor(['host'], undefined)).toBe('/host');
  expect(homeFor(['worker'], 'host')).toBe('/exams');
  expect(homeFor(['worker', 'host'], 'host')).toBe('/host');
  expect(homeFor(['worker', 'host'], 'worker')).toBe('/exams');
  expect(homeFor(['worker', 'host'], undefined)).toBe('/exams');
});

it('[R-UX-067] each role opens only its own screens; #/host is closed to an ISA-only account', () => {
  expect(roleOfPath('/host/checkin/h1')).toBe('host');
  expect(roleOfPath('/exams')).toBe('worker');
  expect(canOpen(['worker'], '/host')).toBe(false);
  expect(canOpen(['worker'], '/host/exams/h1')).toBe(false);
  expect(canOpen(['host'], '/host/checkin/h1')).toBe(true);
});

it('[R-UX-067] the last role is the only thing kept on the device, and junk is ignored', () => {
  const s = store();
  rememberRole('host', s);
  expect(lastRole(s)).toBe('host');
  expect(s.all()).toEqual([['scheduler.lastRole', 'host']]);
  expect(lastRole({ getItem: () => 'admin' })).toBeUndefined();
  expect(isRole('worker')).toBe(true);
  expect(isRole('x')).toBe(false);
});
