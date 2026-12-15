import {
  appointAdmin,
  beforeSignIn,
  createUnit,
  IdentityError,
  isIdentityError,
  resolveSessionChecked,
  type IdentityDeps,
  type SignInDecision,
  type SignInEvent,
  type Written,
} from '@scheduler/engine-identity';

/** What the handlers need from the platform: one transaction at a time, with engine deps. */
export interface Runtime {
  transact<T>(fn: (deps: IdentityDeps) => Promise<T>): Promise<T>;
}

export type CallableCode = 'permission-denied' | 'invalid-argument' | 'internal';

/** Maps an engine error to a callable error code; anything untyped becomes a generic internal error. */
export function callableCode(error: unknown): { code: CallableCode; message: string } {
  if (isIdentityError(error)) {
    const code = error.code === 'NOT_AUTHORIZED' ? 'permission-denied' : 'invalid-argument';
    return { code, message: error.message };
  }
  return { code: 'internal', message: 'Something went wrong. Try again.' };
}

function exactKeys(data: unknown, keys: readonly string[]): Record<string, unknown> {
  const ok = typeof data === 'object' && data !== null && !Array.isArray(data);
  const record = ok ? (data as Record<string, unknown>) : {};
  const extra = Object.keys(record).filter((k) => !keys.includes(k));
  if (!ok || extra.length > 0)
    throw new IdentityError('INVALID_INPUT', 'The request is not valid.');
  return record;
}

/** Writes the audit entries and domain events inside the same transaction as the change. */
function record(deps: IdentityDeps, orgId: string, written: Written<unknown>): void {
  for (const entry of written.audit) deps.tx.set(`orgs/${orgId}/audit/${deps.newId()}`, entry);
  for (const event of written.events) deps.tx.set(`orgs/${orgId}/domainEvents/${event.id}`, event);
}

/** Callable `units.create`: organization admins only. */
// @rule R-SEC-012
export function unitsCreate(rawToken: unknown, data: unknown, runtime: Runtime) {
  return runtime.transact(async (deps) => {
    const ctx = await resolveSessionChecked(rawToken, deps);
    const input = exactKeys(data, ['name']);
    const written = await createUnit(ctx, { name: input.name }, deps);
    record(deps, ctx.orgId, written);
    return written.value;
  });
}

/** Callable `admins.appoint`: organization admins only. */
// @rule R-SEC-012
export function adminsAppoint(rawToken: unknown, data: unknown, runtime: Runtime) {
  return runtime.transact(async (deps) => {
    const ctx = await resolveSessionChecked(rawToken, deps);
    const input = exactKeys(data, ['unitPath', 'personId']);
    const written = await appointAdmin(ctx, input.unitPath, input.personId, deps);
    record(deps, ctx.orgId, written);
    return written.value;
  });
}

/** Blocking sign-in: returns the session claims, or throws NOT_AUTHORIZED to deny the sign-in. */
export function signIn(event: SignInEvent, runtime: Runtime): Promise<SignInDecision> {
  return runtime.transact((deps) => beforeSignIn(event, deps));
}
