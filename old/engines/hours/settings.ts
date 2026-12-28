import { DEFAULT_ORG_POLICY, localDateKey, validateOrgPolicy, weekKeyFor } from '../rules';
import type { OrgPolicy } from '../rules';
import { invalidInput, viaRules } from './errors';
import type { HoursTx } from './ports';

export interface OrgHours {
  readonly timeZone: string;
  readonly policy: OrgPolicy;
  /** The platform ceiling for the hour limits, from the organization record (T-20). */
  readonly ceilingMinutes: number | undefined;
}

const POLICY_KEYS = Object.keys(DEFAULT_ORG_POLICY);

/**
 * The organization's time zone, hour limits and workweek start, read in the transaction. Nothing
 * is defaulted from the caller or the process: a missing organization, time zone or policy
 * throws INVALID_INPUT, and an invalid time zone or limit does too (R-CLM-027, T-20). Only the
 * platform ceiling may be absent on the organization record, which means the default (1200).
 */
export async function loadOrgHours(tx: HoursTx, orgId: string): Promise<OrgHours> {
  const org = await tx.get<Record<string, unknown>>(`orgs/${orgId}`);
  if (org === undefined) throw invalidInput('This organization does not exist.');
  const profile = await tx.get<{ timezone?: unknown }>(`orgs/${orgId}/public/profile`);
  const zone = profile?.timezone;
  if (typeof zone !== 'string') throw invalidInput('The organization time zone is not set.');
  viaRules(() => localDateKey(0, zone));
  const doc = await tx.get<Record<string, unknown>>(`orgs/${orgId}/policy/current`);
  if (doc === undefined) throw invalidInput('This organization has no hour policy yet.');
  const ceiling = org['hourCeilingMinutes'];
  const policy = viaRules(() =>
    validateOrgPolicy(
      Object.fromEntries(POLICY_KEYS.map((k) => [k, doc[k]])),
      ceiling as number | undefined,
    ),
  );
  return { timeZone: zone, policy, ceilingMinutes: ceiling as number | undefined };
}

/** The ledger week an instant (epoch ms) falls in, by the organization's own week (R-HRS-041). */
// @rule R-HRS-041
export function weekKeyOf(settings: OrgHours, instant: number): string {
  return viaRules(() => weekKeyFor(instant, settings.timeZone, settings.policy.workweekStartDay));
}
