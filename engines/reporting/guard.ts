import { requireRole } from '../identity';
import type { Ctx, Role } from '../identity';
import { invalidInput } from './errors';
import { asRecord, isId } from './validate';

/** The caller's context, checked for shape; anything else is INVALID_INPUT (fail closed). */
export function checkCtx(raw: unknown): Ctx {
  const c = asRecord(raw);
  if (c === undefined || !isId(c['orgId']) || !isId(c['pid']) || asRecord(c['units']) === undefined)
    throw invalidInput('The caller context is not valid.');
  return raw as Ctx;
}

const UNIT = /^orgs\/([A-Za-z0-9_-]{1,64})\/units\/([A-Za-z0-9_-]{1,64})$/;
const ORG = /^orgs\/([A-Za-z0-9_-]{1,64})$/;

export function parseUnitPath(path: unknown): { orgId: string; unitId: string } {
  const m = typeof path === 'string' ? UNIT.exec(path) : null;
  if (!m || m[1] === '__proto__' || m[2] === '__proto__')
    throw invalidInput('The unit path is not valid.');
  return { orgId: m[1] as string, unitId: m[2] as string };
}

export function parseOrgPath(path: unknown): string {
  const m = typeof path === 'string' ? ORG.exec(path) : null;
  if (!m || m[1] === '__proto__') throw invalidInput('The organization path is not valid.');
  return m[1] as string;
}

/** Runs the role check and returns the refusal instead of throwing, so its audit entry commits. */
export function roleError(ctx: Ctx, path: string, role: Role): Error | undefined {
  try {
    requireRole(ctx, path, role);
    return undefined;
  } catch (error) {
    return error as Error;
  }
}
