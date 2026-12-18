import { invalidInput, notAuthorized, trialNoticeRequired } from './errors';
import { orgPath, personPath } from './paths';
import type { IdentityDeps } from './ports';
import type { Ctx, OrgDoc, PersonDoc, Written } from './types';

/** The current notice text version; a new version asks everyone again. */
export const TRIAL_NOTICE_VERSION = 'trial-v2';

/**
 * In a trial org every callable except `trial.acknowledge`, `devices.unregister` and `ping`
 * refuses until the person has acknowledged the current notice version. (`resolveSession` runs
 * this for every callable; those three skip it.) After `trialEndsAt` the org is inactive.
 */
// @rule R-ACC-020
export function requireTrialNotice(org: OrgDoc, person: PersonDoc, now: Date, skip: boolean): void {
  if (org.kind !== 'trial') return;
  const end = org.trialEndsAt;
  if (!(end instanceof Date) || now.getTime() >= end.getTime())
    throw notAuthorized('This trial has ended.');
  if (!skip && person.trialNoticeAck?.version !== TRIAL_NOTICE_VERSION) throw trialNoticeRequired();
}

/** Records the person's agreement to the current notice. Twice with the same version writes one audit entry. */
// @rule R-ACC-020
export async function acknowledgeTrialNotice(
  ctx: Ctx,
  textVersion: unknown,
  deps: IdentityDeps,
): Promise<Written<{ version: string }>> {
  if (textVersion !== TRIAL_NOTICE_VERSION)
    throw invalidInput('That notice version is not current.');
  const org = await deps.tx.get<OrgDoc>(orgPath(ctx.orgId));
  const path = personPath(ctx.orgId, ctx.pid);
  const person = await deps.tx.get<PersonDoc>(path);
  if (org?.kind !== 'trial' || !person) throw notAuthorized();
  const value = { version: TRIAL_NOTICE_VERSION };
  if (person.trialNoticeAck?.version === TRIAL_NOTICE_VERSION)
    return { value, audit: [], events: [] };
  const at = deps.now().toISOString();
  deps.tx.set(path, { ...person, trialNoticeAck: { version: value.version, at }, updatedAt: at });
  const entry = {
    actorId: ctx.pid,
    action: 'trial.acknowledge',
    target: path,
    before: null,
    after: { version: value.version },
    at,
  };
  return { value, audit: [entry], events: [] };
}
