import { ApiError } from '../errors';
import { CONFIRM_REASONS, type Input, type Output } from '../types';
import { audit, confirmBy, nameOf, opensAt, ownEvent, requireOpen, settle } from './host-core';
import { HOST_ID, type HostRec, type HostState } from './host-state';
import { iso } from './state';

export const SEARCHES_PER_EVENT = 10;
export const SEARCH_RESULTS = 5;
const WALKIN_KEYS = ['absentPersonId', 'attested', 'eventPath', 'walkInPersonId'];
const OUTCOMES = ['present', 'not_here', 'not_present'] as const;

/** A walk-in search runs from check-in open until the exam's end (T-69). */
function requireSearchTime(r: HostRec, now: number): void {
  if (now < opensAt(r)) throw new ApiError('CHECKIN_NOT_OPEN');
  if (now >= r.endsAt) throw new ApiError('WINDOW_CLOSED');
}

/**
 * At most 5 display names of active ISAs of the unit, never the exam's own ISAs; the query is
 * never kept, only its length. Input first, then the host, then the time, then the limit.
 */
export function search(
  h: HostState,
  input: Input<'attendance.walkInCandidates'>,
  now: number,
): Output<'attendance.walkInCandidates'> {
  const query = typeof input.query === 'string' ? input.query.trim() : '';
  if (query.length < 2 || query.length > 40) throw new ApiError('INVALID_INPUT');
  const r = ownEvent(h, input.eventPath);
  requireSearchTime(r, now);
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
  return results;
}

/**
 * Exactly four keys and `attested: true`; no ID number or note can exist (P-59, L3-4). Outside
 * the running exam the server answers WINDOW_CLOSED (not CHECKIN_NOT_OPEN); a person that cannot
 * be replaced is NOT_ASSIGNED; a refused walk-in is WALKIN_NOT_ELIGIBLE with no reason.
 */
export function request(
  h: HostState,
  input: Input<'attendance.requestSubstitute'>,
  now: number,
): Output<'attendance.requestSubstitute'> {
  const keys = Object.keys(input).sort();
  if (keys.join() !== WALKIN_KEYS.join()) throw new ApiError('RECORD_INVALID');
  if (input.attested !== true) throw new ApiError('INVALID_INPUT');
  const r = ownEvent(h, input.eventPath);
  if (r.cancelled || now < opensAt(r) || now >= r.endsAt) throw new ApiError('WINDOW_CLOSED');
  settle(r, now);
  const absent = r.assignees.find((a) => a.personId === input.absentPersonId);
  if (
    absent === undefined ||
    absent.status === 'checked_in' ||
    absent.status === 'substitute_pending'
  )
    throw new ApiError('NOT_ASSIGNED');
  if (input.absentPersonId === input.walkInPersonId) throw new ApiError('NOT_ASSIGNED');
  if (r.substitutions[absent.personId] !== undefined) throw new ApiError('SUBSTITUTION_EXISTS');
  const person = h.people.find((p) => p.personId === input.walkInPersonId);
  if (person === undefined || !person.eligible) {
    // The reason stays in the server audit entry; the client gets no reason (L3-5).
    audit(h, 'attendance.walkInRefused', now, 'ROSTER_CHECK');
    h.coordinatorNotices.push('walkin.refusedCoordinator');
    throw new ApiError('WALKIN_NOT_ELIGIBLE');
  }
  r.substitutions[absent.personId] = person.personId;
  absent.status = 'substitute_pending';
  audit(h, 'attendance.walkInRequested', now);
  h.coordinatorNotices.push('walkin.toDecide');
  return { substitutionPath: `${r.eventPath}/substitutions/${absent.personId}` };
}

/**
 * "Check-in not run" (P-57), one outcome per call. `present` is the same as Mark present;
 * `not_here` changes nothing and goes to the coordinator (T-69); `not_present` is the
 * coordinator's, so a host gets NOT_AUTHORIZED. The reason is a Mark present reason. Open until
 * the exam's end plus 24 hours; the answer is empty.
 */
export function confirmNotRun(
  h: HostState,
  input: Input<'attendance.confirmNotRun'>,
  now: number,
): Output<'attendance.confirmNotRun'> {
  const ids = Array.isArray(input.personIds) ? input.personIds : [];
  const outcome = input.outcome as string;
  if (ids.length < 1 || ids.length > 40 || !(OUTCOMES as readonly string[]).includes(outcome))
    throw new ApiError('INVALID_INPUT');
  const r = ownEvent(h, input.eventPath);
  if (outcome === 'not_present') throw new ApiError('NOT_AUTHORIZED');
  if (!(CONFIRM_REASONS as readonly string[]).includes(input.reasonCode))
    throw new ApiError('INVALID_INPUT');
  if (ids.includes(HOST_ID)) throw new ApiError('NOT_AUTHORIZED');
  if (r.cancelled || now >= confirmBy(r) || (outcome === 'present' && now < opensAt(r)))
    throw new ApiError('WINDOW_CLOSED');
  settle(r, now);
  for (const id of ids) {
    const a = r.assignees.find((y) => y.personId === id);
    if (a === undefined) throw new ApiError('NOT_ASSIGNED');
    if (outcome === 'present') {
      if (a.status === 'substitute_pending') throw new ApiError('SUBSTITUTION_EXISTS');
      if (a.status !== 'checked_in')
        Object.assign(a, {
          status: 'checked_in',
          method: 'host',
          at: iso(now),
          confirmedAt: now,
          confirmedBy: HOST_ID,
          undone: false,
        });
    } else r.notHere.push(a.personId);
  }
  audit(
    h,
    outcome === 'present' ? 'attendance.notRunConfirmed' : 'attendance.notHereReported',
    now,
  );
  return null;
}

export { nameOf, requireOpen };
