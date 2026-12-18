import { endExclusive, lastDayOf } from '../access-time';
import { zonedToUtc } from '../../time';
import { addDays, todayIn } from '../week';
import type { Input, Member } from '../types';
import { END_EARLY_REASONS, EXTEND_REASONS, WALKIN_DECLINE_REASONS } from '../types';
import { ApiError } from '../errors';
import { fail, record, refuseInTrial, requireUnit } from './admin-guard';
import { MOCK_DOMAIN, TERM_END } from './admin-state';
import type { MockState } from './state';

const PAGE = 20;
const paged = <T>(all: readonly T[], page: number) => ({
  rows: all.slice(page * PAGE, (page + 1) * PAGE),
  nextPage: (page + 1) * PAGE < all.length ? page + 1 : null,
});

export function attentionList(s: MockState, i: Input<'attention.list'>) {
  const unitId = requireUnit(s, i.unitPath, 'attention.list');
  const all = s.admin.attention.filter((a) => a.unitId === unitId);
  const p = paged(all, i.page);
  return { items: p.rows.map(({ unitId: _u, ...a }) => (void _u, a)), nextPage: p.nextPage };
}

const ACTIONS: Readonly<Record<string, string>> = {
  checkin_review: 'review',
  not_run: 'confirm_not_run',
  mismatch: 'review',
  contest: 'correct',
};

export function attentionResolve(s: MockState, i: Input<'attention.resolve'>) {
  const unitId = requireUnit(
    s,
    i.itemPath.replace(/\/attention\/[\w-]+$/, ''),
    'attention.resolve',
  );
  const at = s.admin.attention.findIndex((a) => a.itemPath === i.itemPath && a.unitId === unitId);
  const item = s.admin.attention[at];
  if (item === undefined) return fail('NOT_FOUND');
  if (ACTIONS[item.kind] !== i.action) return fail('INVALID_INPUT');
  s.admin.attention.splice(at, 1);
  record(s, `attention.${i.action}`, item.kind);
  return { itemPath: i.itemPath };
}

export function walkInList(s: MockState, i: Input<'walkIns.list'>) {
  const unitId = requireUnit(s, i.unitPath, 'walkIns.list');
  const all = s.admin.walkIns.filter((w) => w.unitId === unitId);
  const p = paged(all, i.page);
  s.admin.disclosures.push(`walkIns.list:${unitId}`);
  return { rows: p.rows.map(({ unitId: _u, ...w }) => (void _u, w)), nextPage: p.nextPage };
}

/** A walk-in is decided once; approve needs the choice for the other person, decline a fixed reason. */
export function walkInDecide(s: MockState, i: Input<'walkIns.decide'>) {
  const unitId = requireUnit(s, i.walkInPath.replace(/\/events\/.*$/, ''), 'walkIns.decide');
  const w = s.admin.walkIns.find((x) => x.walkInPath === i.walkInPath && x.unitId === unitId);
  if (w === undefined) return fail('NOT_FOUND');
  const okOutcome = i.absentOutcome === 'record_missing' || i.absentOutcome === 'leave';
  const okReason = i.decision === 'approve' || WALKIN_DECLINE_REASONS.includes(i.reason as never);
  if (!okOutcome || !okReason) return fail('INVALID_INPUT');
  if (w.state !== 'pending') return fail('ALREADY_DECIDED');
  if (w.version !== i.version) return fail('VERSION_CONFLICT');
  if (i.decision === 'approve' && w.notEligible) return fail('INVALID_INPUT');
  // T2-016: the ISA must first answer the course question; the request stays pending and no hours count.
  if (i.decision === 'approve' && s.admin.enrolmentPending)
    return fail('ENROLMENT_CONFIRMATION_REQUIRED');
  w.version += 1;
  w.state = i.decision === 'approve' ? 'pending' : 'declined';
  const state = i.decision === 'approve' ? ('approved' as const) : ('declined' as const);
  if (state === 'approved') s.admin.walkIns.splice(s.admin.walkIns.indexOf(w), 1);
  record(s, `walkin.${state}`, i.walkInPath);
  return { walkInPath: i.walkInPath, state, version: w.version };
}

export function membersList(s: MockState, i: Input<'members.list'>) {
  const unitId = requireUnit(s, i.unitPath, 'members.list');
  const all = s.admin.members
    .filter((m) => m.unitId === unitId && (i.kind === undefined || m.kind === i.kind))
    .map(({ unitId: _u, ...m }) => (void _u, m as Member));
  const p = paged(all, i.page);
  return { members: p.rows, nextPage: p.nextPage };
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
    if (have.endsAt === end && todayIn(Date.parse(have.startsAt), ZONE) === i.startsOn)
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
    membershipPath: `orgs/o1/memberships/m${n}`,
    personId: `e:${i.email}`,
    displayName: i.email.split('@')[0] ?? 'New ISA',
    role: 'worker' as const,
    kind: 'temporary' as const,
    startsAt: zonedToUtc(i.startsOn, '00:00', ZONE),
    endsAt: end,
    active: true,
    version: 1,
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
      currentStart: m.startsAt,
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
    startsAt: m.startsAt,
    endsAt: m.endsAt,
  };
}

export const extend = (s: MockState, i: Input<'access.extend'>, now: number) =>
  change(s, i, 'extend', now);
export const endEarly = (s: MockState, i: Input<'access.endEarly'>, now: number) =>
  change(s, i, 'endEarly', now);

export function eventsListUnit(s: MockState, i: Input<'events.listUnit'>) {
  const unitId = requireUnit(s, i.unitPath, 'events.listUnit');
  const events = s.admin.exams
    .filter((e) => e.unitId === unitId)
    .map(({ unitId: _u, ...e }) => (void _u, e));
  return { events };
}
