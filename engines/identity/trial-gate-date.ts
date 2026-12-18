import { invalidInput } from './errors';
import { orgPath } from './paths';
import type { IdentityDeps } from './ports';
import { TrialRefusal } from './trial-errors';
import type { AuditEntry, OrgDoc, PlatformCtx, Written } from './types';

const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** The owner enters a gate date (items 3 and 4); audited; a date only. */
// @rule R-ACC-021
export async function setGateDate(
  owner: PlatformCtx,
  orgId: string,
  item: unknown,
  date: unknown,
  deps: IdentityDeps,
): Promise<Written<{ item: string }>> {
  const org = await deps.tx.get<OrgDoc>(orgPath(orgId));
  if (org?.kind !== 'trial') throw new TrialRefusal('NOT_TRIAL_ORG');
  const key = item === 'chairNotifiedAt' || item === 'shadowConfirmedAt' ? item : undefined;
  if (key === undefined || typeof date !== 'string' || !DAY.test(date))
    throw invalidInput('Enter the date.');
  const profile = await deps.tx.get<{ timezone?: string }>(`orgs/${orgId}/public/profile`);
  if (date > today(deps.now(), profile?.timezone))
    throw invalidInput('The date cannot be in the future.');
  const at = deps.now().toISOString();
  deps.tx.set(orgPath(orgId), { ...org, trialGate: { ...org.trialGate, [key]: date } });
  return {
    value: { item: key },
    audit: [
      {
        actorId: owner.uid,
        action: 'trialAdmin.gateDate',
        target: orgPath(orgId),
        before: null,
        after: { item: key },
        at,
      } satisfies AuditEntry,
    ],
    events: [],
  };
}

/** Today's date (YYYY-MM-DD) in the organization's zone, or UTC when it has none (L17-9). */
function today(now: Date, zone: string | undefined): string {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: zone ?? 'UTC',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(now);
  } catch {
    return now.toISOString().slice(0, 10);
  }
}
