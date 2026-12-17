import { applyTermEnd, IdentityError, resolveSessionChecked } from '@scheduler/engine-identity';
import type { Ctx, TermReapplied } from '@scheduler/engine-identity';
import { writeTrail } from './audit-trail';
import { eventKey, queueNotice, parseUnitPath } from './access-queue';
import { splitRequest } from './access-handlers';
import { releaseAndTell } from './access-release';
import type { AccessRuntimes } from './access-handlers';

export const TERM_PAGE = 100;

export interface TermApplyPage {
  readonly processed: number;
  readonly changed: number;
  readonly failed: number;
  /** Pass this as `after` for the next page; null when the term has no more workers. */
  readonly next: string | null;
}

/** One worker, one transaction: the new end, the audit entry and the notices together. */
async function applyOne(
  rt: AccessRuntimes,
  ctx: Ctx,
  unitPath: string,
  termId: string,
  pid: string,
) {
  const { orgId, unitId } = parseUnitPath(unitPath);
  const out = await rt.identity.transact(async (deps) => {
    const written = await applyTermEnd(ctx, unitPath, pid, termId, deps);
    await writeTrail(deps, orgId, written);
    const v = written.value;
    if (!v.changed || v.endsAt === null) return v;
    const base = { recipientId: pid, unitId };
    if (v.releaseFrom === null)
      await queueNotice(deps, orgId, {
        kind: 'access_extended',
        key: eventKey('termext', unitId, v.endsAt),
        ...base,
      });
    if (v.noticeNow)
      await queueNotice(deps, orgId, {
        kind: 'access_ending',
        key: eventKey('ending', unitId, v.endsAt),
        ...base,
      });
    return v;
  });
  if (out.changed && out.releaseFrom !== null) await releaseShorter(rt, orgId, unitPath, pid, out);
  return out.changed;
}

async function releaseShorter(
  rt: AccessRuntimes,
  orgId: string,
  unitPath: string,
  pid: string,
  v: TermReapplied,
) {
  const endsAt = v.endsAt as string;
  const changed = {
    membershipPath: '',
    personId: pid,
    version: Date.parse(endsAt),
    startsAt: endsAt,
    endsAt,
    noticeNow: false,
    releaseFrom: v.releaseFrom,
  };
  await releaseAndTell(rt, orgId, unitPath, changed);
}

/**
 * Callable `access.applyTermEnd`: re-applies the term's access end to its workers, one page of
 * 100 per call, one membership per transaction (R-ACC-031). A failure on one worker is counted
 * and the rest continue; the unit admin repeats the call from `next` until it is null.
 */
// @rule R-ACC-031
export async function accessApplyTermEnd(
  rawToken: unknown,
  data: unknown,
  rt: AccessRuntimes,
): Promise<TermApplyPage> {
  const { unitPath, rest } = splitRequest(data);
  const termId = String(rest['termId']);
  const after = typeof rest['after'] === 'string' ? rest['after'] : null;
  if (Object.keys(rest).some((k) => k !== 'termId' && k !== 'after'))
    throw new IdentityError('INVALID_INPUT', 'The request is not valid.');
  const ctx = await rt.identity.transact((deps) => resolveSessionChecked(rawToken, deps));
  if (!(ctx.units[parseUnitPath(unitPath).unitId] ?? []).includes('unit_admin'))
    throw new IdentityError('NOT_AUTHORIZED', 'You do not have access to this.');
  const ids = await rt.source.termWorkers(unitPath, termId, after, TERM_PAGE);
  let changed = 0;
  let failed = 0;
  for (const pid of ids) {
    try {
      if (await applyOne(rt, ctx, unitPath, termId, pid)) changed += 1;
    } catch {
      failed += 1;
    }
  }
  const next = ids.length === TERM_PAGE ? (ids[ids.length - 1] as string) : null;
  return { processed: ids.length, changed, failed, next };
}
