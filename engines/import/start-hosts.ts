import type { Ctx } from '../identity';
import { jobPath } from './paths';
import type { ImportDeps, ImportScope } from './ports';
import type { Outcome } from './run-analysis';
import { EMPTY } from './start-types';
import type { Begun } from './start-types';
import { audit } from './trail';
import type { Counts, JobDoc } from './types';

export interface HostsLoad {
  readonly base: JobDoc;
  readonly importId: string;
  readonly out: Extract<Outcome, { refused: null }>;
}

/** A faculty file: the pairs go to the directory in memory; the job keeps counts only. */
export async function loadHosts(
  s: ImportScope,
  ctx: Ctx,
  h: HostsLoad,
  deps: ImportDeps,
): Promise<Begun> {
  const { base, importId, out } = h;
  const { pairs, skipped } = out.hosts as NonNullable<typeof out.hosts>;
  await deps.directory.register(base.orgId, pairs);
  const counts: Counts = { ...EMPTY, rows: out.rows, people: pairs.length };
  s.tx.set(jobPath(base.orgId, base.unitId, importId), { ...base, status: 'committed', counts });
  await audit(s, base.orgId, {
    actorId: ctx.pid,
    action: 'import.hostsLoaded',
    target: jobPath(base.orgId, base.unitId, importId),
    after: { kind: 'hosts', rows: out.rows, people: pairs.length, skipped },
  });
  return {
    finished: true,
    importId,
    orgId: base.orgId,
    unitId: base.unitId,
    refused: null,
    chunks: [],
    issues: 0,
    counts,
  };
}
