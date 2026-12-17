import { IdentityError } from '../identity';
import type { Ctx } from '../identity';
import { invalidInput } from './errors';
import { asRecord, isId } from './validate';

/** The caller's context, checked for shape; anything else is INVALID_INPUT (fail closed). */
export function checkCtx(raw: unknown): Ctx {
  const c = asRecord(raw);
  if (c === undefined || !isId(c['orgId']) || !isId(c['pid']) || asRecord(c['units']) === undefined)
    throw invalidInput('The caller context is not valid.');
  return raw as Ctx;
}

/** Refused as NOT_AUTHORIZED, the same code Identity gives. */
export const notAuthorized = (message = 'You do not have access to this.'): IdentityError =>
  new IdentityError('NOT_AUTHORIZED', message);
