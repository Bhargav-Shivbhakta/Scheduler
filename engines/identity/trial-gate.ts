import { trialDatesValid } from './trial-org';
import type { OrgDoc } from './types';

/** `system/trialGate`: set by `purge --rehearsal` and by the bootstrap's audit-log check. */
export interface TrialGateDoc {
  readonly purgeRehearsedAt?: string;
  readonly dataAccessLogsOnAt?: string;
  /** When the bootstrap wrote the owner's address list (P-67, L17-1). */
  readonly ownerListSetAt?: string;
}

export const TRIAL_GATE_PATH = 'system/trialGate';

const placeholder = (v: unknown) => typeof v !== 'string' || v.trim() === '' || /[{}]/.test(v);
const dated = (v: unknown) => typeof v === 'string' && !Number.isNaN(Date.parse(v));

/**
 * The trial gate (spec §0): the item numbers that do not hold yet, in order. Items 1 (P-67),
 * 2 (consent per tester), 6 (Microsoft off) and 7 (features off) are enforced where they act and
 * are not listed here; the rest must all hold before anyone but the owner's own worker account
 * is added.
 */
// @rule R-PRV-032
export function trialGateMissing(org: OrgDoc, gate: TrialGateDoc | undefined, now: Date): number[] {
  const missing: number[] = [];
  if (!dated(org.trialGate?.chairNotifiedAt)) missing.push(3);
  if (!dated(org.trialGate?.shadowConfirmedAt)) missing.push(4);
  const startsAt = org.trialStartsAt;
  const dates = startsAt instanceof Date && trialDatesValid(org, startsAt);
  const future = org.trialEndsAt instanceof Date && org.trialEndsAt.getTime() > now.getTime();
  if (!dates || !future || !dated(gate?.purgeRehearsedAt)) missing.push(5);
  if (placeholder(org.operatorName) || placeholder(org.privacyContact)) missing.push(8);
  if (!dated(gate?.dataAccessLogsOnAt) || !dated(gate?.ownerListSetAt)) missing.push(9);
  return missing;
}
