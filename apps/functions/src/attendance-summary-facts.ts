import { CONTEST_WINDOW_MS } from '@scheduler/engine-attendance';
import { ReportingError } from '@scheduler/engine-reporting';
import type { ShiftFact, ShiftMethod, ShiftStatus } from '@scheduler/engine-reporting';

/** The check-in record as the summary needs it: the same fields an admin's audited read returns. */
export interface CheckinView {
  readonly status:
    'pending' | 'present' | 'no_check_in' | 'not_run' | 'substitute_pending' | 'substituted';
  readonly method: 'code' | 'host' | 'correction' | 'admin_confirm' | 'substitute' | null;
  readonly at: string | null;
  readonly hostConfirmedAt: string | null;
  readonly contest: { readonly decideBy: string } | null;
  readonly correction: { readonly at: string } | null;
  /** Only on the unit admin's read: the own-code check-in came after the start (R-CHK-045). */
  readonly afterStartAt?: string;
  /** An approved walk-in covered this person: the coordinator, not a request, changes it (M2). */
  readonly substitutedBy?: true;
}

/** What the slot, its event and its offering say about one shift. */
export interface ShiftBase {
  readonly personId: string;
  readonly eventId: string;
  readonly slotPath: string;
  readonly course: string;
  readonly title: string;
  readonly startsAt: number;
  readonly endsAt: number;
  readonly creditMinutes: number;
}

export const invalidRecord = (what: string): ReportingError =>
  new ReportingError('RECORD_INVALID', `The stored ${what} record is not valid.`);

function ms(v: unknown, what: string): number {
  const t = typeof v === 'string' ? Date.parse(v) : Number.NaN;
  if (Number.isNaN(t)) throw invalidRecord(what);
  return t;
}

export function statusOf(v: CheckinView | undefined): ShiftStatus {
  if (v === undefined || v.status === 'pending') return 'pending';
  if (v.status === 'not_run' || v.status === 'substitute_pending' || v.status === 'substituted')
    return v.status;
  if (v.status === 'present') return v.method === 'correction' ? 'corrected' : 'present';
  return v.contest !== null && v.correction === null ? 'contested' : 'missing';
}

const METHODS: Record<string, ShiftMethod> = {
  code: 'code',
  host: 'host',
  correction: 'admin_correction',
  admin_confirm: 'admin_confirm',
  substitute: 'walk_in',
};

/**
 * Until when the record can still change. A row not closed out yet can become "No check-in
 * recorded" and then be contested, so its date is the latest the record can change (Legal L13-3).
 */
function changeableUntil(
  s: ShiftStatus,
  v: CheckinView | undefined,
  endsAt: number,
): number | null {
  if (s === 'contested') return ms(v?.contest?.decideBy, 'check-in');
  const open = s === 'not_run' || s === 'substitute_pending';
  if (open || (s === 'missing' && v?.correction === null) || s === 'pending')
    // The window closes by the exam's end at the latest, so this is an upper bound (R-CHK-033).
    return endsAt + CONTEST_WINDOW_MS;
  return null;
}

/**
 * One shift as Reporting reads it, in general words. The check-in's method becomes `code`, `host`
 * or `admin_correction`; who confirmed becomes a role, never a person; the contest reference is
 * given only where the worker can still ask for a correction (their own summary).
 */
export function factOf(
  b: ShiftBase,
  v: CheckinView | undefined,
  checkinPath: string | null,
): ShiftFact {
  const status = statusOf(v);
  const method =
    status === 'present' || status === 'corrected' ? (METHODS[v?.method ?? ''] ?? null) : null;
  const changedAt = v?.correction
    ? ms(v.correction.at, 'check-in')
    : method === 'host' && v?.hostConfirmedAt
      ? ms(v.hostConfirmedAt, 'check-in')
      : null;
  const askable =
    status === 'missing' &&
    v?.correction === null &&
    v?.contest === null &&
    v.substitutedBy !== true;
  return {
    ...b,
    status,
    method,
    checkedInAt: method !== null && v?.at ? ms(v.at, 'check-in') : null,
    confirmedByRole:
      method === 'host'
        ? 'host'
        : method === 'admin_correction' || method === 'admin_confirm'
          ? 'admin'
          : null,
    changeableUntil: changeableUntil(status, v, b.endsAt),
    changedAt,
    contestRef: askable ? checkinPath : null,
    lateAt: v?.afterStartAt ? ms(v.afterStartAt, 'check-in') : null,
  };
}

/** A walk-in's own request that was not approved: no minutes, no method, nothing to change. */
export function walkInFact(a: {
  readonly personId: string;
  readonly slot: Omit<ShiftBase, 'personId' | 'course' | 'title'> & { readonly endsAt: number };
  readonly context: { readonly course: string; readonly title: string };
  readonly path: string;
}): ShiftFact {
  const { slotPath, eventId, startsAt, endsAt } = a.slot;
  return {
    personId: a.personId,
    eventId,
    slotPath,
    startsAt,
    endsAt,
    ...a.context,
    creditMinutes: 0,
    status: 'walk_in_not_approved',
    method: null,
    checkedInAt: null,
    confirmedByRole: null,
    changeableUntil: null,
    changedAt: null,
    contestRef: null,
    lateAt: null,
  };
}
