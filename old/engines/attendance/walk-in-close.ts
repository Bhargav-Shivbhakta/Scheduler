import type { TxScope } from '../booking';
import { buildCheckin } from './docs';
import type { EventRef } from './paths';
import { checkinPathOf } from './paths';
import { loadCheckin } from './slot';
import { walkInLockPathOf } from './substitution';
import type { SubstitutionDoc, SubstitutionReason } from './substitution';
import { writeTrail } from './trail';
import { iso } from './validate';

/**
 * A declined or expired substitution (P-59): the walk-in gets nothing in the app, the original's
 * slot stays `unconfirmed` with minutes counted and the record reads `not_run`, so the coordinator
 * resolves it with `confirmNotRun`. It never becomes a no-show by itself. Pay is decided by the
 * university's HR process, never by the app (R-CHK-039).
 */
// @rule R-CHK-039
export async function closeWithout(
  scope: TxScope,
  ref: EventRef,
  sub: SubstitutionDoc,
  s: {
    readonly subPath: string;
    readonly outcome: 'declined' | 'expired';
    readonly now: number;
    readonly actorId: string;
    readonly reason: SubstitutionReason | null;
    readonly originalAbsent: boolean | null;
    readonly hostIds: readonly string[];
  },
): Promise<void> {
  const at = iso(s.now);
  scope.tx.set(s.subPath, {
    ...sub,
    status: s.outcome,
    decidedAt: at,
    decidedBy: s.actorId === 'system' ? null : s.actorId,
    reasonCode: s.reason,
    originalAbsent: s.originalAbsent,
    updatedAt: at,
  });
  scope.tx.delete(walkInLockPathOf(ref, sub.walkInPersonId));
  const existing = await loadCheckin(scope.tx, ref, sub.absentPersonId);
  const over = { status: 'not_run', at } as const;
  const doc = buildCheckin(ref, sub.absentPersonId, s.hostIds, at, existing, over);
  scope.tx.set(checkinPathOf(ref, sub.absentPersonId), doc);
  await decided(scope, ref, sub, s.subPath, s.outcome, s.actorId, s.originalAbsent);
}

/** The audit entry and the event that tells both people and the coordinator what was decided. */
export async function decided(
  scope: TxScope,
  ref: EventRef,
  sub: SubstitutionDoc,
  subPath: string,
  outcome: 'approved' | 'declined' | 'expired',
  actorId: string,
  originalAbsent: boolean | null,
): Promise<void> {
  const eventPath = `orgs/${ref.orgId}/units/${ref.unitId}/events/${ref.eventId}`;
  await writeTrail(scope, ref.orgId, {
    actorId,
    action: `attendance.walkIn${outcome[0]?.toUpperCase()}${outcome.slice(1)}`,
    target: subPath,
    subjectId: sub.absentPersonId,
    after: { personId: sub.absentPersonId, walkInId: sub.walkInPersonId, outcome },
    event: {
      type: 'attendance.walkInDecided',
      payload: {
        path: subPath,
        eventPath,
        personId: sub.absentPersonId,
        walkInId: sub.walkInPersonId,
        outcome,
        originalAbsent: originalAbsent === true,
      },
    },
  });
}
