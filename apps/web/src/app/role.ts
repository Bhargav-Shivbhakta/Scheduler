import type { Role } from '../api/types';

const KEY = 'scheduler.lastRole';

/** Professor screens live under `#/host`; everything else is the ISA's. */
export const roleOfPath = (path: string): Role => (path.startsWith('/host') ? 'host' : 'worker');

export const isRole = (v: unknown): v is Role => v === 'worker' || v === 'host';

/** The role last used on this device. It holds no personal data (T-69); nothing else is kept. */
export function lastRole(
  storage: Pick<Storage, 'getItem'> = window.localStorage,
): Role | undefined {
  const raw = storage.getItem(KEY);
  return isRole(raw) ? raw : undefined;
}

export function rememberRole(
  role: Role,
  storage: Pick<Storage, 'setItem'> = window.localStorage,
): void {
  storage.setItem(KEY, role);
}

/** Where a person starts: their only role, or the one they used last (ISA when there is none). */
// @rule R-UX-067
export function homeFor(roles: readonly Role[], last: Role | undefined): string {
  const only = roles.length === 1 ? roles[0] : undefined;
  const pick = only ?? (last !== undefined && roles.includes(last) ? last : 'worker');
  return pick === 'host' && roles.includes('host') ? '/host' : '/exams';
}

/** A route is open only to a role the person holds; the server checks it again on every call. */
export const canOpen = (roles: readonly Role[], path: string): boolean =>
  roles.includes(roleOfPath(path));
