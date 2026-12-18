import { resolveStale } from './attention';
import { parseItem } from './item-doc';
import { opsRoot } from './paths';
import type { HealthLog, HealthRuntime } from './ports';
import type { CheckId } from './types';
import { PAGE_SIZE } from './types';

type Resolved = (orgId: string, itemPath: string) => Promise<'by_action' | 'condition_cleared'>;

/** Every unit path of the organization, one bounded page at a time. */
async function unitRoots(rt: HealthRuntime, orgId: string): Promise<string[]> {
  const roots: string[] = [];
  let after: string | undefined;
  for (;;) {
    const page = await rt.transact((s) =>
      s.tx.listPage<unknown>(`orgs/${orgId}/units`, {
        limit: PAGE_SIZE,
        ...(after === undefined ? {} : { afterId: after }),
      }),
    );
    roots.push(...page.map((u) => `orgs/${orgId}/units/${u.id}`));
    const last = page[page.length - 1];
    if (page.length < PAGE_SIZE || last === undefined) return roots;
    after = last.id;
  }
}

async function resolveScope(
  rt: HealthRuntime,
  orgId: string,
  root: string,
  collection: string,
  kinds: ReadonlySet<CheckId>,
  startedAt: string,
  how: Resolved,
): Promise<number> {
  let after: string | undefined;
  let resolved = 0;
  for (;;) {
    const page = await rt.transact((s) =>
      s.tx.listPage<unknown>(collection, {
        where: { field: 'status', equals: 'open' },
        limit: PAGE_SIZE,
        ...(after === undefined ? {} : { afterId: after }),
      }),
    );
    for (const row of page) {
      const item = parseItem(row.data);
      if (!kinds.has(item.kind) || item.lastSeenAt >= startedAt) continue;
      const path = `${collection}/${row.id}`;
      const mode = await how(orgId, path);
      if (await rt.transact((s) => resolveStale(s, orgId, root, path, startedAt, mode)))
        resolved += 1;
    }
    const last = page[page.length - 1];
    if (page.length < PAGE_SIZE || last === undefined) return resolved;
    after = last.id;
  }
}

/**
 * After a run, every open item of a check that finished all its pages and that the run did not
 * see again is resolved: the condition has cleared, or a person acted (R-HLT-007). A check that
 * failed or was cut short resolves nothing, so an unseen item is never closed by a gap.
 */
// @rule R-HLT-007
export async function reconcileItems(
  rt: HealthRuntime,
  orgId: string,
  kinds: ReadonlySet<CheckId>,
  startedAt: string,
  how: Resolved,
  log: HealthLog,
): Promise<number> {
  if (kinds.size === 0) return 0;
  let total = 0;
  const roots = [
    ...(await unitRoots(rt, orgId)).map((r) => [r, `${r}/attention`] as const),
    [opsRoot(orgId), `${opsRoot(orgId)}/items`] as const,
  ];
  for (const [root, collection] of roots) {
    try {
      total += await resolveScope(rt, orgId, root, collection, kinds, startedAt, how);
    } catch {
      log('health.reconcileFailed', { orgId });
    }
  }
  return total;
}
