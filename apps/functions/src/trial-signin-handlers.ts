import {
  beforeTrialSignIn,
  checkEmailSend,
  type EmailSendEvent,
  type RuntimeEnv,
  type SignInDecision,
  type TrialSignInEvent,
} from '@scheduler/engine-identity';
import { writeTrail } from './audit-trail';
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
}

/** `beforeEmailSent`: nothing is sent unless this returns (R-SEC-063, R-SEC-064). */
// @rule R-SEC-063
export function trialEmailSend(event: EmailSendEvent, t: TrialSignInRuntime): Promise<void> {
  return t.runtime.transact((deps) =>
    checkEmailSend(event, { tx: deps.tx, now: deps.now, pepper: t.pepper, tenantId: t.tenantId }),
  );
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
    const decision = await beforeTrialSignIn(event, { pepper: t.pepper, env }, deps);
    await writeTrail(deps, decision.orgId, { audit: decision.audit, events: [] });
    return decision;
  });
}
