import { CONFIRM_TEXT, productionRefusals, type TrialToolEnv } from './guards';

/** What the purge needs from the database; the real one is in `firestore-port.ts`. */
export interface PurgePort {
  /** Names of the org's top-level subcollections (people, units, audit, outbox and so on). */
  collections(orgPath: string): Promise<readonly string[]>;
  /** Deletes up to `limit` documents (with their subcollections) from one collection; returns how many. */
  deletePage(collectionPath: string, limit: number): Promise<number>;
  deleteDoc(path: string): Promise<boolean>;
  /** True when a legal hold covers the org; a read error must reject (fail closed). */
  legalHold(orgPath: string): Promise<boolean>;
  /** Auth users of the trial tenant, device and feed tokens, export objects: deleted by the adapter. */
  deleteTenantData(orgId: string): Promise<{ authUsers: number; tokens: number; objects: number }>;
  writeDestruction(id: string, record: Record<string, number | string>): Promise<void>;
  /** Marks `system/trialGate.purgeRehearsedAt`. */
  markRehearsed(at: string): Promise<void>;
}

export interface PurgeOptions {
  readonly orgId: string;
  readonly confirm: string;
  readonly rehearsal: boolean;
  readonly env: TrialToolEnv;
  readonly now: () => Date;
}

export const PAGE = 300;

export class PurgeRefused extends Error {}

/**
 * Deletes the whole trial org: every subcollection in pages of 300, then the tenant's Auth users,
 * tokens and files, then `system/trialLinkSends`, writing one destruction record per collection
 * with counts only. Safe to re-run after a failure part-way: each run deletes what is left.
 * With `--rehearsal` it runs the same code on a copy org and marks the gate on success.
 */
// @rule R-PRV-033
export async function purgeTrialOrg(
  port: PurgePort,
  o: PurgeOptions,
): Promise<Record<string, number>> {
  if (o.confirm !== CONFIRM_TEXT) throw new PurgeRefused('the confirmation text is wrong');
  const bad = productionRefusals(o.env);
  if (bad.length > 0) throw new PurgeRefused(bad.join('; '));
  const orgPath = `orgs/${o.orgId}`;
  if (!o.rehearsal && /^rehearsal-/.test(o.orgId))
    throw new PurgeRefused('a rehearsal copy is not the trial org');
  if (o.rehearsal && !/^rehearsal-/.test(o.orgId))
    throw new PurgeRefused('a rehearsal runs on a copy org only');
  if (await port.legalHold(orgPath)) throw new PurgeRefused('a legal hold covers this org');
  const counts: Record<string, number> = {};
  for (const name of await port.collections(orgPath))
    counts[name] = await drain(port, `${orgPath}/${name}`);
  counts['trialLinkSends'] = await drain(port, 'system/trialLinkSends');
  const tenant = await port.deleteTenantData(o.orgId);
  Object.assign(counts, tenant);
  await port.deleteDoc(orgPath);
  const at = o.now().toISOString();
  for (const [name, n] of Object.entries(counts))
    await port.writeDestruction(`${o.orgId}-${name}-${at}`, {
      collection: name,
      count: n,
      at,
      rehearsal: o.rehearsal ? 1 : 0,
    });
  if (o.rehearsal) await port.markRehearsed(at);
  return counts;
}

async function drain(port: PurgePort, path: string): Promise<number> {
  let total = 0;
  for (;;) {
    const n = await port.deletePage(path, PAGE);
    total += n;
    if (n < PAGE) return total;
  }
}
