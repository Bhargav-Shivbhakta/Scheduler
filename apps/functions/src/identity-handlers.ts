import {
  activateOrg,
  appointAdmin,
  beforeSignIn,
  createUnit,
  grantOrgAdmin,
  IdentityError,
  isIdentityError,
  isTrialRefusal,
  type TrialRefusalCode,
  resolvePlatformOwner,
  resolveSessionChecked,
  revokeOrgAdmin,
  type SignInDecision,
  type SignInEvent,
} from '@scheduler/engine-identity';
import { writeTrail, type HandlerDeps } from './audit-trail';

/** What the handlers need from the platform: one transaction at a time, with engine deps. */
export interface Runtime {
  transact<T>(fn: (deps: HandlerDeps) => Promise<T>): Promise<T>;
}

export type CallableCode =
  | 'permission-denied'
  | 'invalid-argument'
  | 'unauthenticated'
  | 'failed-precondition'
  | 'already-exists'
  | 'resource-exhausted'
  | 'aborted'
  | 'internal';

const CODES = {
  NOT_AUTHORIZED: 'permission-denied',
  INVALID_INPUT: 'invalid-argument',
  SESSION_EXPIRED: 'unauthenticated',
  MFA_REQUIRED: 'failed-precondition',
  TRIAL_NOTICE_REQUIRED: 'permission-denied',
  RECORD_INVALID: 'internal',
  ACCESS_END_UNSET: 'failed-precondition',
  EMAIL_DOMAIN_NOT_ALLOWED: 'invalid-argument',
  ALREADY_A_WORKER: 'already-exists',
  DATE_OUT_OF_RANGE: 'invalid-argument',
  END_AFTER_TERM: 'invalid-argument',
  RATE_LIMITED: 'resource-exhausted',
  VERSION_CONFLICT: 'aborted',
} as const;

/** Maps an engine error to a callable error; `appCode` lets the app show the right screen. */
export function callableCode(error: unknown): {
  code: CallableCode;
  message: string;
  appCode?: string;
  details?: Record<string, string | number>;
} {
  if (isIdentityError(error)) {
    // A stored-record fault never shows its sentence; the app shows the generic one.
    const message =
      error.code === 'RECORD_INVALID' ? 'Something went wrong. Try again.' : error.message;
    const details = error.details === undefined ? {} : { details: { ...error.details } };
    return { code: CODES[error.code], message, appCode: error.code, ...details };
  }
  if (isTrialRefusal(error)) {
    return { code: 'permission-denied', message: TRIAL_MESSAGES[error.code], appCode: error.code };
  }
  return { code: 'internal', message: 'Something went wrong. Try again.' };
}

/** One fixed sentence per trial refusal code; never an address, a code from Firebase or a count. */
const TRIAL_MESSAGES: Record<TrialRefusalCode, string> = {
  NOT_ON_ROSTER: 'This account is not registered for the trial.',
  WRONG_ACCOUNT: 'Use your @sdsu.edu account.',
  ORG_INACTIVE: 'This trial is not active.',
  LINK_EXPIRED: 'This sign-in link has expired.',
  RATE_LIMITED: 'Too many links sent. Try again later.',
  TRIAL_NOTICE_REQUIRED: 'Please read and agree to the trial notice first.',
  TRIAL_GATE_INCOMPLETE: 'The trial gate is not complete.',
  OWNER_ONLY_WORKER: 'The owner may take part only as an ISA.',
  OWNER_CHECK_UNAVAILABLE: 'This cannot be checked right now. Try again later.',
  NOT_TRIAL_ORG: 'This is only for trial organizations.',
};

function exactKeys(data: unknown, keys: readonly string[]): Record<string, unknown> {
  const ok = typeof data === 'object' && data !== null && !Array.isArray(data);
  const record = ok ? (data as Record<string, unknown>) : {};
  const extra = Object.keys(record).filter((k) => !keys.includes(k));
  if (!ok || extra.length > 0)
    throw new IdentityError('INVALID_INPUT', 'The request is not valid.');
  return record;
}

/** Callable `units.create`: organization admins only. */
// @rule R-SEC-012
export function unitsCreate(rawToken: unknown, data: unknown, runtime: Runtime) {
  return runtime.transact(async (deps) => {
    const ctx = await resolveSessionChecked(rawToken, deps);
    const input = exactKeys(data, ['name']);
    const written = await createUnit(ctx, { name: input.name }, deps);
    await writeTrail(deps, ctx.orgId, written);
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
    await writeTrail(deps, ctx.orgId, written);
    return written.value;
  });
}

/** Callable `orgs.activate`: platform owner only; needs the agreement date and HECVAT reference. */
export function orgsActivate(rawToken: unknown, data: unknown, runtime: Runtime) {
  return runtime.transact(async (deps) => {
    const owner = await resolvePlatformOwner(rawToken, deps);
    const input = exactKeys(data, ['orgId', 'agreementSignedAt', 'hecvatRef']);
    const written = await activateOrg(owner, input.orgId, input as never, deps);
    await writeTrail(deps, written.value.orgId, written);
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
      await writeTrail(deps, String(input.orgId), written);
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
    await writeTrail(deps, decision.orgId, { audit: decision.audit, events: [] });
    return decision;
  });
}
