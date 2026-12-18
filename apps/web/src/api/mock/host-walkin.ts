import { ApiError } from '../errors';
import type { Input, Output } from '../types';
import { audit, confirmBy, nameOf, opensAt, ownEvent, requireOpen, settle } from './host-core';
import { type HostRec, type HostState } from './host-state';
import { iso } from './state';

export const SEARCHES_PER_EVENT = 10;
export const SEARCH_RESULTS = 5;
const WALKIN_KEYS = ['absentPersonId', 'attested', 'eventPath', 'walkInPersonId'];

/** Walk-in search and request run from check-in open until the exam ends (T-69). */
function requireWalkInTime(r: HostRec, now: number): void {
  if (now < opensAt(r)) throw new ApiError('CHECKIN_NOT_OPEN', { at: iso(opensAt(r)) });
  if (now >= r.endsAt) throw new ApiError('CHECKIN_CLOSED', { at: iso(confirmBy(r)) });
}

/** At most 5 display names of active ISAs of the unit; the query is never kept, only its length. */
export function search(
  h: HostState,
  input: Input<'attendance.walkInSearch'>,
  now: number,
): Output<'attendance.walkInSearch'> {
  const r = ownEvent(h, input.eventPath);
  requireWalkInTime(r, now);
  const query = typeof input.query === 'string' ? input.query.trim() : '';
  if (query.length < 2 || query.length > 40) throw new ApiError('INVALID_INPUT');
  const used = h.searches[r.eventPath] ?? 0;
  if (used >= SEARCHES_PER_EVENT) throw new ApiError('RATE_LIMITED');
  h.searches[r.eventPath] = used + 1;
  const taken = new Set(r.assignees.map((a) => a.personId));
  const results = h.people
    .filter(
      (p) => !taken.has(p.personId) && p.displayName.toLowerCase().includes(query.toLowerCase()),
    )
    .slice(0, SEARCH_RESULTS)
    .map((p) => ({ personId: p.personId, displayName: p.displayName }));
  h.disclosures.push({
    kind: 'walkin_search',
    eventPath: r.eventPath,
    subjectIds: results.map((x) => x.personId),
    recipientKind: h.trial ? 'trial_participant' : 'school_official',
    basis: h.trial ? 'trial_consent' : 'legitimate_educational_interest',
    purpose: 'exam_supervision',
    at: now,
    views: 1,
    queryLength: query.length,
  });
  audit(h, 'attendance.walkInSearched', now, String(query.length));
  return { results };
}

/** Exactly four keys and `attested: true`; no ID number or note can exist (P-59, L3-4). */
export function request(
  h: HostState,
  input: Input<'attendance.walkIn'>,
  now: number,
): Output<'attendance.walkIn'> {
  const r = ownEvent(h, input.eventPath);
  const keys = Object.keys(input).sort();
  if (keys.join() !== WALKIN_KEYS.join() || input.attested !== true)
    throw new ApiError('RECORD_INVALID');
  requireWalkInTime(r, now);
  settle(r, now);
  const absent = r.assignees.find((a) => a.personId === input.absentPersonId);
  const person = h.people.find((p) => p.personId === input.walkInPersonId);
  if (absent === undefined || absent.status === 'checked_in' || person === undefined)
    throw new ApiError('INVALID_INPUT');
  if (r.substitutions[absent.personId] !== undefined) throw new ApiError('SUBSTITUTION_EXISTS');
  if (!person.eligible) {
    // The reason stays in the server audit entry; the client gets no reason (L3-5).
    audit(h, 'attendance.walkInRefused', now, 'ROSTER_CHECK');
    h.coordinatorNotices.push('walkin.refusedCoordinator');
    throw new ApiError('WALKIN_NOT_ELIGIBLE');
  }
  r.substitutions[absent.personId] = person.personId;
  absent.status = 'substitute_pending';
  audit(h, 'attendance.walkInRequested', now);
  h.coordinatorNotices.push('walkin.toDecide');
  return {
    walkInPath: `${r.eventPath}/substitutions/${absent.personId}`,
    state: 'pending_approval',
  };
}

/**
 * "Check-in not run" answers (P-57): "Was here" marks the person present; "Wasn't here" changes
 * nothing and goes to the coordinator (T-69). Open until the exam's end plus 24 hours.
 */
export function confirmNotRun(
  h: HostState,
  input: Input<'attendance.confirmNotRun'>,
  now: number,
): Output<'attendance.confirmNotRun'> {
  const r = ownEvent(h, input.eventPath);
  settle(r, now);
  const notRun = r.assignees.some((a) => a.status === 'not_run');
  if (!notRun) throw new ApiError('SLOT_STATE');
  if (now >= confirmBy(r)) throw new ApiError('WINDOW_CLOSED');
  const answers = Array.isArray(input.answers) ? input.answers : [];
  if (answers.length < 1 || answers.length > 40) throw new ApiError('INVALID_INPUT');
  for (const x of answers) {
    const a = r.assignees.find((y) => y.personId === x.personId);
    if (a === undefined || (x.answer !== 'present' && x.answer !== 'absent'))
      throw new ApiError('INVALID_INPUT');
    if (x.answer === 'present') {
      Object.assign(a, { status: 'checked_in', method: 'host', at: iso(now), confirmedAt: now });
    } else r.notHere.push(a.personId);
  }
  audit(h, 'attendance.notRunConfirmed', now);
  return { recorded: answers.length };
}

export { nameOf, requireOpen };
