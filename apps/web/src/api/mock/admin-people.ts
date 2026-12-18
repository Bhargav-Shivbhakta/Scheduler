import { endExclusive, lastDayOf } from '../access-time';
import { zonedToUtc } from '../../time';
import { addDays, todayIn } from '../week';
import type { Input, Member } from '../types';
import {
  END_EARLY_REASONS,
  EVENTS_RANGE_DAYS,
  EXTEND_REASONS,
  WALKIN_DECLINE_REASONS,
} from '../types';
import { ApiError } from '../errors';
import { exactKeys, fail, record, refuseInTrial, requireUnit } from './admin-guard';
import { MOCK_DOMAIN, TERM_END } from './admin-state';
import type { MockState } from './state';

const PAGE = 20;
const paged = <T>(all: readonly T[], page: number) => ({
  rows: all.slice(page * PAGE, (page + 1) * PAGE),
  nextPage: (page + 1) * PAGE < all.length ? page + 1 : null,
});

const ATTENTION_PAGE = 50;

/** `health.attention`: this unit's open items, never one about the coordinator's own record; an audited read. */
export function attentionList(s: MockState, i: Input<'health.attention'>) {
  const unitId = requireUnit(s, i.unitPath, 'health.attention');
  const all = s.admin.attention.filter((a) => a.unitId === unitId && a.status === 'open' && !a.own);
  const rows = all.slice(i.page * ATTENTION_PAGE, (i.page + 1) * ATTENTION_PAGE);
  s.admin.disclosures.push(`health.attention:${unitId}`);
  return {
    items: rows.map(({ unitId: _u, own: _o, ...a }) => (void [_u, _o], a)),
    nextPage: (i.page + 1) * ATTENTION_PAGE < all.length ? i.page + 1 : null,
  };
}

export function walkInList(s: MockState, i: Input<'walkIns.list'>) {
  const unitId = requireUnit(s, i.unitPath, 'walkIns.list');
  const all = s.admin.walkIns.filter((w) => w.unitId === unitId);
  const p = paged(all, i.page);
  s.admin.disclosures.push(`walkIns.list:${unitId}`);
  return { rows: p.rows.map(({ unitId: _u, ...w }) => (void _u, w)), nextPage: p.nextPage };
}

const UNIT_OF = /^(orgs\/[\w-]+\/units\/[\w-]+)\/substitutions\/[\w-]+$/;

/** The decision's input, in the server's order: `originalAbsent` is a boolean first, then the decision, the reason and that the two fit. */
function checkWalkIn(i: Input<'attendance.decideSubstitution'>): void {
  // The server answers a non-boolean `originalAbsent` with RECORD_INVALID, which the web shows as the generic sentence.
  if (typeof i.originalAbsent !== 'boolean') fail('UNKNOWN');
  const reasons: readonly string[] = ['approve_covered', ...WALKIN_DECLINE_REASONS];
  if (i.decision !== 'approve' && i.decision !== 'decline') fail('INVALID_INPUT');
  if (!reasons.includes(i.reasonCode)) fail('INVALID_INPUT');
  if ((i.decision === 'approve') !== (i.reasonCode === 'approve_covered')) fail('INVALID_INPUT');
}

/**
 * `attendance.decideSubstitution`, in the server's order: input, then the record (none is NOT_CONTESTABLE, also for a
 * path of the wrong shape), already decided, expired (WINDOW_CLOSED), the caller's role, then the walk-in's own
 * eligibility and course answer. The server answers with nothing.
 */
export function walkInDecide(s: MockState, i: Input<'attendance.decideSubstitution'>, now: number) {
  checkWalkIn(i);
  const path = typeof i.subPath === 'string' ? UNIT_OF.exec(i.subPath) : null;
  const w = s.admin.walkIns.find((x) => x.subPath === i.subPath);
  if (path === null || w === undefined) return fail('NOT_CONTESTABLE');
  if (w.state !== 'pending') return fail('ALREADY_DECIDED');
  if (now >= Date.parse(w.dueAt)) return fail('WINDOW_CLOSED');
  const unitId = requireUnit(s, path[1], 'attendance.decideSubstitution');
  if (w.unitId !== unitId) return fail('NOT_AUTHORIZED');
  if (i.decision === 'approve' && w.notEligible) return fail('WALKIN_NOT_ELIGIBLE');
  // T2-016: the ISA must first answer the course question; the request stays pending and no minutes count.
  if (i.decision === 'approve' && s.admin.enrolmentPending)
    return fail('ENROLMENT_CONFIRMATION_REQUIRED');
  const state = i.decision === 'approve' ? ('approved' as const) : ('declined' as const);
  if (state === 'approved') s.admin.walkIns.splice(s.admin.walkIns.indexOf(w), 1);
  else w.state = 'declined';
  record(s, `walkin.${state}`, i.subPath);
  if (state === 'approved') record(s, `walkin.originalAbsent=${i.originalAbsent}`, i.subPath);
  return {};
}

const CURSOR = /^\d{1,6}$/;
const PAGE_50 = 50;

/** A cursor the server gave (here the offset); anything else is INVALID_INPUT. */
function offsetOf(cursor: unknown): number {
  if (cursor === undefined) return 0;
  return typeof cursor === 'string' && CURSOR.test(cursor) ? Number(cursor) : fail('INVALID_INPUT');
}

/** `members.list`: 50 a page by cursor; this department's shift count only; records only a coordinator may read (T2-018). */
export function membersList(s: MockState, i: Input<'members.list'>) {
  exactKeys(i, ['unitPath'], ['cursor']);
  const unitId = requireUnit(s, i.unitPath, 'members.list');
  const at = offsetOf(i.cursor);
  const all = s.admin.members.filter((m) => m.unitId === unitId);
  const rows = all.slice(at, at + PAGE_50).map(({ unitId: _u, ...m }) => (void _u, m as Member));
  s.admin.disclosures.push(`members.list:${unitId}`);
  return { members: rows, nextCursor: at + PAGE_50 < all.length ? String(at + PAGE_50) : null };
}

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const ZONE = 'America/Los_Angeles';
const today = (now: number): string => todayIn(now, ZONE);

/** Dates in range, never past the term's last day, and at most 50 adds a day (L14-1). */
function checkDates(s: MockState, i: Input<'access.addTemporary'>, now: number): void {
  const t = today(now);
  if (i.startsOn < t || i.startsOn > addDays(t, 90) || i.endsOn < i.startsOn)
    throw new ApiError('DATE_OUT_OF_RANGE');
  if (i.endsOn > TERM_END) throw new ApiError('END_AFTER_TERM', { latest: TERM_END });
  s.admin.addLog = s.admin.addLog.filter((x) => now - x < 24 * 3_600_000);
  if (s.admin.addLog.length >= 50) throw new ApiError('RATE_LIMITED');
}

/** `access.addTemporary`: refused in a trial org; the end never passes the term's last day (P-68). */
export function addTemporary(s: MockState, i: Input<'access.addTemporary'>, now: number) {
  refuseInTrial(s, 'access.addTemporary');
  const unitId = requireUnit(s, i.unitPath, 'access.addTemporary');
  if (i.hrHireConfirmed !== true || !DATE.test(i.startsOn) || !DATE.test(i.endsOn))
    return fail('INVALID_INPUT');
  if (!i.email.toLowerCase().endsWith(`@${MOCK_DOMAIN}`)) return fail('EMAIL_DOMAIN_NOT_ALLOWED');
  checkDates(s, i, now);
  const end = endExclusive(i.endsOn, ZONE);
  const have = s.admin.members.find((m) => m.unitId === unitId && m.personId === `e:${i.email}`);
  if (have !== undefined) {
    if (have.endsAt === end && todayIn(Date.parse(have.startsAt ?? ''), ZONE) === i.startsOn)
      return {
        personId: have.personId,
        membershipPath: have.membershipPath,
        version: have.version,
        created: false,
      };
    return fail('ALREADY_A_WORKER');
  }
  s.admin.addLog.push(now);
  const n = s.admin.members.length + 1;
  const m = {
    membershipPath: `${i.unitPath}/memberships/p-new${n}`,
    personId: `e:${i.email}`,
    displayName: `ISA ${String(n).padStart(4, '0')}`,
    role: 'worker' as const,
    kind: 'temporary' as const,
    startsAt: zonedToUtc(i.startsOn, '00:00', ZONE),
    endsAt: end,
    active: true,
    recordsOnly: false,
    version: 1,
    futureShifts: 0,
    setBy: { role: 'coordinator' as const, displayName: 'Casey Lark' },
    unitId,
  };
  s.admin.members.push(m);
  record(s, 'access.temporaryAdded', unitId);
  return { personId: m.personId, membershipPath: m.membershipPath, version: 1, created: true };
}

function change(s: MockState, i: Input<'access.extend'>, mode: 'extend' | 'endEarly', now: number) {
  const unitId = requireUnit(s, i.unitPath, `access.${mode}`);
  const reasons: readonly string[] = mode === 'extend' ? EXTEND_REASONS : END_EARLY_REASONS;
  const m = s.admin.members.find((x) => x.unitId === unitId && x.personId === i.personId);
  if (m === undefined || !DATE.test(i.newEndsOn) || !reasons.includes(i.reason))
    return fail('INVALID_INPUT');
  if (m.version !== i.version)
    throw new ApiError('VERSION_CONFLICT', {
      currentStart: m.startsAt ?? '',
      currentEnd: m.endsAt ?? '',
    });
  const current = lastDayOf(m.endsAt ?? endExclusive(TERM_END, ZONE), ZONE);
  const bad =
    mode === 'extend' ? i.newEndsOn <= current : i.newEndsOn < today(now) || i.newEndsOn >= current;
  if (bad) throw new ApiError('DATE_OUT_OF_RANGE', { reason: `DATE_OUT_OF_RANGE_${mode}` });
  if (mode === 'extend' && i.newEndsOn > TERM_END)
    throw new ApiError('END_AFTER_TERM', { latest: TERM_END });
  m.endsAt = endExclusive(i.newEndsOn, ZONE);
  m.version += 1;
  record(s, `access.${mode}`, unitId);
  return {
    membershipPath: m.membershipPath,
    personId: m.personId,
    version: m.version,
    startsAt: m.startsAt ?? '',
    endsAt: m.endsAt ?? '',
  };
}

export const extend = (s: MockState, i: Input<'access.extend'>, now: number) =>
  change(s, i, 'extend', now);
export const endEarly = (s: MockState, i: Input<'access.endEarly'>, now: number) =>
  change(s, i, 'endEarly', now);

/** `events.listUnit`: a range of at most 120 days, 50 a page; states and head counts, never a worker's name (T2-018). */
export function eventsListUnit(s: MockState, i: Input<'events.listUnit'>) {
  exactKeys(i, ['unitPath', 'from', 'to'], ['cursor']);
  const unitId = requireUnit(s, i.unitPath, 'events.listUnit');
  const from = Date.parse(i.from);
  const to = Date.parse(i.to);
  if (
    Number.isNaN(from) ||
    Number.isNaN(to) ||
    from > to ||
    to - from > EVENTS_RANGE_DAYS * 86_400_000
  )
    return fail('INVALID_INPUT');
  const at = offsetOf(i.cursor);
  const all = s.admin.exams.filter(
    (e) => e.unitId === unitId && Date.parse(e.endsAt) >= from && Date.parse(e.startsAt) < to,
  );
  const events = all.slice(at, at + PAGE_50).map(({ unitId: _u, ...e }) => (void _u, e));
  return { events, nextCursor: at + PAGE_50 < all.length ? String(at + PAGE_50) : null };
}
