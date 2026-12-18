import { emailIndexPath, membershipPath, orgPath, personPath } from './paths';
import type { IdentityDeps } from './ports';
import { allowPath } from './trial-link';
import { eraseQueuePath, erasePath, type EraseRecord } from './trial-remove';

export interface Destruction {
  readonly pid: string;
  readonly at: string;
  /** Counts only: no name, address or ID number is ever kept (R-ACC-022). */
  readonly counts: Readonly<Record<string, number>>;
}
export const destructionPath = (orgId: string, pid: string): string =>
  `orgs/${orgId}/trialDestruction/${pid}`;

/** The testers waiting to be erased (at most 10), oldest first. */
export async function erasePending(orgId: string, deps: IdentityDeps): Promise<string[]> {
  const queue = await deps.tx.get<{ pids: readonly string[] }>(eraseQueuePath(orgId));
  return [...(queue?.pids ?? [])];
}

/**
 * Erases one removed tester: the person record, email index, allow-list entry and every
 * membership are deleted, the erase record is cleared, and a destruction record keeps only the
 * date and counts. The caller deletes the person's devices and feed tokens first (they sit under
 * the person record) and runs each tester in its own transaction, so one failure never stops
 * the others (R-ACC-022). Safe to repeat.
 */
// @rule R-ACC-022
export async function eraseTester(
  orgId: string,
  pid: string,
  deps: IdentityDeps,
  removed: Readonly<Record<string, number>> = {},
): Promise<Destruction | undefined> {
  const rec = await deps.tx.get<EraseRecord>(erasePath(orgId, pid));
  if (rec === undefined) return undefined;
  const memberships = await deps.tx.listMemberships(orgId, pid);
  for (const m of memberships) deps.tx.delete(membershipPath(orgId, m.unitId, pid));
  const person = await deps.tx.get(personPath(orgId, pid));
  if (person !== undefined) deps.tx.delete(personPath(orgId, pid));
  // Counted from what exists before anything is deleted (R-ACC-022).
  const index = await deps.tx.get(emailIndexPath(orgId, rec.hmac));
  const allow = await deps.tx.get(allowPath(orgId, rec.hmac));
  if (index !== undefined) deps.tx.delete(emailIndexPath(orgId, rec.hmac));
  if (allow !== undefined) deps.tx.delete(allowPath(orgId, rec.hmac));
  deps.tx.delete(erasePath(orgId, pid));
  const queue = await deps.tx.get<{ pids: readonly string[] }>(eraseQueuePath(orgId));
  deps.tx.set(eraseQueuePath(orgId), { pids: (queue?.pids ?? []).filter((p) => p !== pid) });
  const out: Destruction = {
    pid,
    at: deps.now().toISOString(),
    counts: {
      people: person === undefined ? 0 : 1,
      memberships: memberships.length,
      index: (index === undefined ? 0 : 1) + (allow === undefined ? 0 : 1),
      ...removed,
    },
  };
  deps.tx.set(destructionPath(orgId, pid), { at: out.at, ...out.counts, org: orgPath(orgId) });
  return out;
}

/** Queued erases whose 7-day deadline has passed: each one is an alert (L17-6, R-ACC-025). */
// @rule R-ACC-025
export async function eraseOverdue(orgId: string, deps: IdentityDeps): Promise<string[]> {
  const late: string[] = [];
  for (const pid of await erasePending(orgId, deps)) {
    const rec = await deps.tx.get<EraseRecord>(erasePath(orgId, pid));
    if (rec !== undefined && Date.parse(rec.dueBy) < deps.now().getTime()) late.push(pid);
  }
  return late;
}

/** The purge is overdue when 5 days have passed since `trialEndsAt` and the org still exists. */
// @rule R-ACC-025
export const PURGE_ALERT_DAYS = 5;
export function purgeOverdue(endsAt: Date | null | undefined, now: Date): boolean {
  return endsAt instanceof Date && now.getTime() - endsAt.getTime() > PURGE_ALERT_DAYS * 86_400_000;
}
