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
  /** `authUid` of each person in the org: the only Auth users the purge may delete. */
  authUidsOf(orgPath: string): Promise<readonly string[]>;
  /** Deletes exactly these Auth users of the org's tenant; returns how many existed. */
  deleteAuthUsers(uids: readonly string[]): Promise<number>;
  /** HMAC IDs in `orgs/{o}/trialAllow`: the link-send records of this org's testers only. */
  allowHmacs(orgPath: string): Promise<readonly string[]>;
  deleteLinkSends(hmacs: readonly string[]): Promise<number>;
  /** Number of device tokens under the org's people (they go with the people; counted first). */
  countDevices(orgPath: string): Promise<number>;
  /** Export and upload objects under this org's prefix in the private buckets. */
  deleteObjects(orgId: string): Promise<number>;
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
 * Deletes the whole trial org: every subcollection in pages of 300, then this org's own Auth users,
 * link-send records, device tokens and files, writing one destruction record per collection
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
  // Everything found by looking at the org's own data comes first, so a re-run after a failure
  // still knows whom to delete. Nothing outside this org is touched (R-PRV-033).
  const uids = await port.authUidsOf(orgPath);
  const hmacs = await port.allowHmacs(orgPath);
  const counts: Record<string, number> = { devices: await port.countDevices(orgPath) };
  counts['authUsers'] = await port.deleteAuthUsers(uids);
  counts['linkSends'] = await port.deleteLinkSends(hmacs);
  counts['objects'] = await port.deleteObjects(o.orgId);
  for (const name of await port.collections(orgPath))
    counts[name] = await drain(port, `${orgPath}/${name}`);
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
