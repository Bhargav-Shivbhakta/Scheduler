import {
  beforeOwnerSignIn,
  beforeTrialSignIn,
  type OwnerSignInEvent,
  type OwnerSignInDecision,
  checkEmailSend,
  type EmailSendEvent,
  type RuntimeEnv,
  type SignInDecision,
  type TrialSignInEvent,
  TrialRefusal,
} from '@scheduler/engine-identity';
import { writeTrail, type HandlerDeps } from './audit-trail';
import type { Runtime } from './identity-handlers';

/** The only project the trial may run in (P-65); production is never on this list. */
export const STAGING_PROJECTS: readonly string[] = ['scheduler-9f248'];

export interface TrialSignInRuntime {
  readonly runtime: Runtime;
  readonly pepper: string;
  /** The Identity Platform tenant ID of the trial (`sdsu-trial`). */
  readonly tenantId: string;
  readonly quartersEnv: string;
  readonly projectId: string;
  /** `TRIAL_ORG_ID`: when set, the tenant must resolve to exactly this org. */
  readonly orgId?: string;
}

/** `beforeEmailSent`: nothing is sent unless this returns (R-SEC-063, R-SEC-064). */
// @rule R-SEC-063
export function trialEmailSend(event: EmailSendEvent, t: TrialSignInRuntime): Promise<void> {
  return t.runtime.transact(async (deps) => {
    const none = event.tenantId === undefined || event.tenantId === null || event.tenantId === '';
    if (none || (t.tenantId !== '' && event.tenantId === t.tenantId)) await requireStaging(deps, t);
    await checkEmailSend(event, {
      tx: deps.tx,
      now: deps.now,
      pepper: t.pepper,
      tenantId: t.tenantId,
    });
  });
}

/** No link is sent unless this runtime, this project and `system/environment` all say staging. */
async function requireStaging(deps: HandlerDeps, t: TrialSignInRuntime): Promise<void> {
  const doc = await deps.tx.get<{ kind?: unknown }>('system/environment');
  const ok =
    t.quartersEnv === 'staging' &&
    STAGING_PROJECTS.includes(t.projectId) &&
    doc?.kind === 'staging';
  if (!ok) throw new TrialRefusal('ORG_INACTIVE');
}

/** `beforeUserSignedIn` for the trial tenant; the first binding is audited (R-SEC-004). */
// @rule R-PRV-032
export function trialSignIn(
  event: TrialSignInEvent,
  t: TrialSignInRuntime,
): Promise<SignInDecision> {
  return t.runtime.transact(async (deps) => {
    const doc = await deps.tx.get<{ kind?: unknown }>('system/environment');
    const env: RuntimeEnv = {
      quartersEnv: t.quartersEnv,
      projectId: t.projectId,
      stagingProjects: STAGING_PROJECTS,
      environmentKind: typeof doc?.kind === 'string' ? doc.kind : undefined,
    };
    const decision = await beforeTrialSignIn(
      event,
      { pepper: t.pepper, env, ...(t.orgId === undefined ? {} : { orgId: t.orgId }) },
      deps,
    );
    await writeTrail(deps, decision.orgId, { audit: decision.audit, events: [] });
    return decision;
  });
}

/**
 * `beforeUserSignedIn` for a sign-in outside any tenant: only the platform owner gets in (T-83).
 * Runs on staging only, and the owner's sign-in is audited in the trial org's log.
 */
// @rule R-ACC-023
export function ownerSignIn(
  event: OwnerSignInEvent,
  t: TrialSignInRuntime,
): Promise<OwnerSignInDecision> {
  return t.runtime.transact(async (deps) => {
    if (t.orgId === undefined || t.orgId === '') throw new TrialRefusal('ORG_INACTIVE');
    await requireStaging(deps, t);
    const decision = await beforeOwnerSignIn(
      event,
      { pepper: t.pepper, auditTarget: `orgs/${t.orgId}` },
      deps,
    );
    await writeTrail(deps, t.orgId, { audit: decision.audit, events: [] });
    return decision;
  });
}
