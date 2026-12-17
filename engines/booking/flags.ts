import { recordInvalid } from './errors';
import type { ReadOnlyTx } from './ports';
import { asRecord } from './validate';

const FLAG_KEYS = ['surveysEnabled', 'overCapRequestsEnabled'] as const;

/**
 * The organization's feature flags (R-SEC-038, server-only), each off unless explicitly `true`. A
 * flag that is present but not a boolean fails closed. `overCapRequestsEnabled` is switched on only
 * on the university's written instruction (R-HRS-055).
 */
export async function loadFlags(tx: ReadOnlyTx, orgId: string) {
  const flags = asRecord(await tx.get<unknown>(`orgs/${orgId}/flags/current`));
  for (const key of FLAG_KEYS) {
    const value = flags?.[key];
    if (value !== undefined && typeof value !== 'boolean') throw recordInvalid('feature flags');
  }
  return {
    surveysEnabled: flags?.['surveysEnabled'] === true,
    overCapEnabled: flags?.['overCapRequestsEnabled'] === true,
  };
}
