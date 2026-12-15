import {
  activateOrg,
  appointAdmin,
  beforeSignIn,
  createUnit,
  grantOrgAdmin,
  IdentityError,
  isIdentityError,
  resolvePlatformOwner,
  resolveSessionChecked,
  revokeOrgAdmin,
  type IdentityDeps,
  type SignInDecision,
  type SignInEvent,
  type Written,
} from '@scheduler/engine-identity';

/** What the handlers need from the platform: one transaction at a time, with engine deps. */
export interface Runtime {
  transact<T>(fn: (deps: IdentityDeps) => Promise<T>): Promise<T>;
}

export type CallableCode =
  'permission-denied' | 'invalid-argument' | 'unauthenticated' | 'failed-precondition' | 'internal';

const CODES = {
  NOT_AUTHORIZED: 'permission-denied',
  INVALID_INPUT: 'invalid-argument',
  SESSION_EXPIRED: 'unauthenticated',
  MFA_REQUIRED: 'failed-precondition',
} as const;

/** Maps an engine error to a callable error; `appCode` lets the app show the right screen. */
export function callableCode(error: unknown): {
  code: CallableCode;
  message: string;
  appCode?: string;
} {
  if (isIdentityError(error)) {
    return { code: CODES[error.code], message: error.message, appCode: error.code };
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

/** Callable `orgs.activate`: platform owner only; needs the agreement date and HECVAT reference. */
export function orgsActivate(rawToken: unknown, data: unknown, runtime: Runtime) {
  return runtime.transact(async (deps) => {
    const owner = await resolvePlatformOwner(rawToken, deps);
    const input = exactKeys(data, ['orgId', 'agreementSignedAt', 'hecvatRef']);
    const written = await activateOrg(owner, input.orgId, input as never, deps);
    record(deps, written.value.orgId, written);
    return written.value;
  });
}

function orgAdminCall(flag: boolean) {
  return (rawToken: unknown, data: unknown, runtime: Runtime) =>
    runtime.transact(async (deps) => {
      const owner = await resolvePlatformOwner(rawToken, deps);
      const input = exactKeys(data, ['orgId', 'personId']);
      const change = flag ? grantOrgAdmin : revokeOrgAdmin;
      const written = await change(owner, input.orgId, input.personId, deps);
      record(deps, String(input.orgId), written);
      return written.value;
    });
}

/** Callables `orgAdmins.grant` and `orgAdmins.revoke`: platform owner only. */
export const orgAdminsGrant = orgAdminCall(true);
export const orgAdminsRevoke = orgAdminCall(false);

/** Blocking sign-in: returns the session claims, or throws to deny; the first binding is audited. */
export function signIn(event: SignInEvent, runtime: Runtime): Promise<SignInDecision> {
  return runtime.transact(async (deps) => {
    const decision = await beforeSignIn(event, deps);
    record(deps, decision.orgId, { value: null, audit: decision.audit, events: [] });
    return decision;
  });
}
