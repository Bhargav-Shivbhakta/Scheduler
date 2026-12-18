import { ApiError } from '../errors';
import type { ErrorCode } from '../types';
import { ORG_ID, type AdminMock } from './admin-state';
import type { MockState } from './state';

const UNIT = new RegExp(`^orgs/${ORG_ID}/units/([A-Za-z0-9_-]+)$`);

export const fail = (code: ErrorCode, details = {}): never => {
  throw new ApiError(code, details);
};

/** A coordinator of this exact department; anyone else is refused (and the refusal is audited). */
export function requireUnit(s: MockState, path: unknown, what: string): string {
  const a: AdminMock = s.admin;
  const id = typeof path === 'string' ? UNIT.exec(path)?.[1] : undefined;
  if (id === undefined) return fail('INVALID_INPUT');
  const ok = a.who?.roles.includes('unit_admin') === true && a.who.units.some((u) => u.id === id);
  if (!ok) {
    a.audit.push(`refused:${what}`);
    return fail('NOT_AUTHORIZED');
  }
  return id;
}

/** The server reads exactly the keys a callable names, no more and none missing, before anything else (readInput). */
export function exactKeys(
  input: unknown,
  required: readonly string[],
  optional: readonly string[] = [],
): void {
  const ok = typeof input === 'object' && input !== null && !Array.isArray(input);
  const rec = ok ? (input as Record<string, unknown>) : {};
  const bad =
    !ok ||
    Object.keys(rec).some((k) => !required.includes(k) && !optional.includes(k)) ||
    required.some((k) => rec[k] === undefined);
  if (bad) fail('INVALID_INPUT');
}

export function requireRole(s: MockState, role: string, what: string): void {
  if (s.admin.who?.roles.includes(role as never) !== true) {
    s.admin.audit.push(`refused:${what}`);
    fail('NOT_AUTHORIZED');
  }
}

export const isTrial = (s: MockState): boolean => s.admin.who?.orgKind === 'trial';

/** Every trial-org switch is refused on the server, not only hidden on the screen (L3-1, L3-10, L3-11, L3-14). */
export function refuseInTrial(s: MockState, what: string): void {
  if (isTrial(s)) {
    s.admin.audit.push(`refused:${what}`);
    fail('NOT_AUTHORIZED');
  }
}

export const record = (s: MockState, kind: string, target: string): void => {
  s.admin.audit.push(`${kind}:${target}`);
};
export const disclose = (s: MockState, kind: string, target: string): void => {
  s.admin.disclosures.push(`${kind}:${target}`);
};
