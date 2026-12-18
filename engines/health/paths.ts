import { createHash } from 'node:crypto';
import type { CheckId, Finding } from './types';

/** A short stable hash of a path, so an ID never carries the path itself. */
export const targetHash = (path: string): string =>
  createHash('sha256').update(path).digest('hex').slice(0, 20);

export const itemId = (checkId: CheckId, targetPath: string): string =>
  `${checkId}_${targetHash(targetPath)}`;

export const runPath = (orgId: string, date: string): string => `orgs/${orgId}/healthRuns/${date}`;
export const notifiedPath = (orgId: string, date: string, pid: string): string =>
  `orgs/${orgId}/healthRuns/${date}/notified/${pid}`;
export const statePath = (orgId: string): string => `orgs/${orgId}/healthState/last`;
export const fixesPath = (orgId: string, checkId: CheckId, target: string): string =>
  `orgs/${orgId}/healthFixes/${itemId(checkId, target)}`;
export const nightsPath = (orgId: string, checkId: CheckId): string =>
  `orgs/${orgId}/healthNights/${checkId}`;
export const correctionPath = (orgId: string, pid: string, id: string): string =>
  `orgs/${orgId}/people/${pid}/corrections/${id}`;
export const opsRoot = (orgId: string): string => `orgs/${orgId}/healthOps`;
export const metaPath = (scope: string): string => `${scope}/attentionMeta/open`;

/** Where an item of a finding lives: the unit's attention list, or the ops list. */
export function itemCollection(orgId: string, f: Pick<Finding, 'audience' | 'unitPath'>): string {
  return f.audience === 'ops' || f.unitPath === undefined
    ? `${opsRoot(orgId)}/items`
    : `${f.unitPath}/attention`;
}
