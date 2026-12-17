import {
  refuseInTrial,
  requireTrialFeaturesOff,
  resolveSessionChecked,
  type Ctx,
  type OrgDoc,
  type TrialOffFeature,
} from '@scheduler/engine-identity';
import type { HandlerDeps } from './audit-trail';

/**
 * A session for a callable whose feature is off in a trial org (R-PRV-032, gate item 7): the
 * organization is read in the same transaction as the session, and a trial org is refused with
 * NOT_AUTHORIZED before anything is read or written. With no `feature` the callable is allowed in
 * a trial, but only while surveys, the Score and over-20 requests are all still off.
 */
// @rule R-PRV-032
export async function sessionWithTrialOff(
  rawToken: unknown,
  deps: HandlerDeps,
  feature?: TrialOffFeature,
): Promise<Ctx> {
  const ctx = await resolveSessionChecked(rawToken, deps);
  const org = await deps.tx.get<OrgDoc>(`orgs/${ctx.orgId}`);
  if (org?.kind !== 'trial') return ctx;
  if (feature !== undefined) refuseInTrial(org, feature);
  else requireTrialFeaturesOff(org);
  return ctx;
}
