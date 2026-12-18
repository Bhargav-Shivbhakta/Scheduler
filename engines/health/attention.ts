import { record } from '../audit';
import { checkFinding, isFull, parseItem, parseMeta } from './item-doc';
import type { ItemDoc } from './item-doc';
import { itemCollection, itemId, metaPath, opsRoot, runPath } from './paths';
import type { HealthScope } from './ports';
import { parseRun, withNewItem } from './run-doc';
import { allowHealthField, HEALTH_ACTOR } from './trail';
import type { Finding } from './types';

export type UpsertResult = 'created' | 'seen' | 'capped';

const scopeRoot = (orgId: string, f: Pick<Finding, 'audience' | 'unitPath'>): string =>
  f.audience === 'ops' || f.unitPath === undefined ? opsRoot(orgId) : f.unitPath;

async function audit(scope: HealthScope, orgId: string, action: string, path: string, f: ItemDoc) {
  const deps = { newId: scope.newId, now: scope.now, allowField: allowHealthField };
  const entry = {
    actorId: HEALTH_ACTOR,
    action,
    target: path,
    categories: [f.category],
    after: { checkId: f.kind, cause: `health.${f.kind}` },
    ...(f.subjectIds.length === 0 ? {} : { subjectIds: f.subjectIds.slice(0, 10) }),
  };
  await record(scope.tx, orgId, entry, deps);
}

/**
 * Creates or refreshes the item of one finding. The ID is deterministic (check ID plus a hash of
 * the target), so the same fault seen again only updates `lastSeenAt` (R-HLT-007). A unit holds
 * at most 500 open items; past that nothing is cut silently, the list says it is full and ops
 * is alerted. Call inside one transaction per item.
 */
// @rule R-HLT-007
export async function upsertItem(
  scope: HealthScope,
  orgId: string,
  runDate: string,
  finding: Finding,
): Promise<UpsertResult> {
  const f = checkFinding(orgId, finding);
  const path = `${itemCollection(orgId, f)}/${itemId(f.checkId, f.targetPath)}`;
  const nowIso = scope.now().toISOString();
  const old = await scope.tx.get<unknown>(path);
  const prev = old === undefined ? undefined : parseItem(old);
  const base = {
    kind: f.checkId,
    targetPath: f.targetPath,
    category: f.category,
    audience: f.audience,
    subjectIds: [...f.subjectIds],
    labels: { ...f.labels },
    lastSeenAt: nowIso,
  };
  if (prev?.status === 'open') {
    scope.tx.set(path, { ...prev, ...base, createdAt: prev.createdAt, status: 'open' });
    return 'seen';
  }
  const metaAt = metaPath(scopeRoot(orgId, f));
  const meta = parseMeta(await scope.tx.get<unknown>(metaAt));
  if (isFull(meta)) {
    scope.tx.set(metaAt, { count: meta.count, capped: true });
    return 'capped';
  }
  const item = { ...base, createdAt: nowIso, status: 'open' as const };
  scope.tx.set(path, item);
  scope.tx.set(metaAt, { count: meta.count + 1, capped: meta.capped });
  await audit(scope, orgId, 'health.itemCreated', path, item);
  if (f.audience !== 'ops' && f.unitPath !== undefined) {
    const run = parseRun(await scope.tx.get(runPath(orgId, runDate)));
    scope.tx.set(runPath(orgId, runDate), withNewItem(run, f.unitPath.split('/')[3] as string));
  }
  return 'created';
}

/** Resolves one open item that no run has seen since `startedAtIso`; does nothing if it changed. */
export async function resolveStale(
  scope: HealthScope,
  orgId: string,
  root: string,
  path: string,
  startedAtIso: string,
  how: 'condition_cleared' | 'by_action',
): Promise<boolean> {
  const raw = await scope.tx.get<unknown>(path);
  if (raw === undefined) return false;
  const item = parseItem(raw);
  if (item.status !== 'open' || item.lastSeenAt >= startedAtIso) return false;
  const nowIso = scope.now().toISOString();
  scope.tx.set(path, { ...item, status: 'resolved', resolvedAt: nowIso, resolvedHow: how });
  const metaAt = metaPath(root);
  const meta = parseMeta(await scope.tx.get<unknown>(metaAt));
  scope.tx.set(metaAt, { count: Math.max(0, meta.count - 1), capped: false });
  await audit(scope, orgId, 'health.itemResolved', path, item);
  return true;
}
