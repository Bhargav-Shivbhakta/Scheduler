import { SEVEN_DAYS_MS } from './access-guard';
import { accessState, parseWorkerAccess } from './access-window';
import { membershipPath, parseUnitPath } from './paths';
import type { IdentityDeps } from './ports';
import type { MembershipDoc, Written } from './types';
import { requireId } from './validate';

export type NoticeMark =
  | { readonly marked: true; readonly endsAt: string; readonly startsAt: string }
  | { readonly marked: false };

/**
 * The daily job's marker for the 7-day notice (R-NOT-050): it re-reads the window, and only when
 * the access is still open, ends within 7 days and no notice was queued for THIS end, does it
 * set `noticeSentFor`. The caller queues the notice in the same transaction. The version is not
 * bumped, so a coordinator's open screen is not made stale by a notice.
 */
// @rule R-NOT-050
export async function markEndingNoticeSent(
  unitPath: string,
  personId: unknown,
  deps: IdentityDeps,
): Promise<Written<NoticeMark>> {
  const { orgId, unitId } = parseUnitPath(unitPath);
  const pid = requireId(personId, 'person');
  const path = membershipPath(orgId, unitId, pid);
  const m = await deps.tx.get<MembershipDoc>(path);
  const no: Written<NoticeMark> = { value: { marked: false }, audit: [], events: [] };
  if (!m?.active || !m.roles.includes('worker')) return no;
  const access = parseWorkerAccess(m.workerAccess);
  const now = deps.now().getTime();
  if (accessState(access, now) !== 'open') return no;
  if (Date.parse(access.endsAt) - now > SEVEN_DAYS_MS || access.noticeSentFor === access.endsAt)
    return no;
  const at = deps.now().toISOString();
  deps.tx.set(path, { ...m, workerAccess: { ...access, noticeSentFor: access.endsAt } });
  const audit = {
    actorId: 'system',
    action: 'access.noticeQueued',
    target: path,
    before: null,
    after: { endsAt: access.endsAt },
    at,
  };
  const value = { marked: true as const, endsAt: access.endsAt, startsAt: access.startsAt };
  return { value, audit: [audit], events: [] };
}
