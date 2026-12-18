import { record, recordRead } from '../audit';
import type { Disclosure } from '../audit';
import type { BookingTx, TxScope } from '../booking';
import { requireHostOf } from '../identity';
import type { Ctx } from '../identity';
import { AttendanceError, invalidInput } from './errors';
import { checkCtx } from './guard';
import { loadEvent } from './load';
import { parseEventPath } from './paths';
import type { AttendanceDeps } from './ports';
import { withRetry } from './retry';
import { searchCountPathOf } from './substitution';
import { allowAttendanceField } from './trail';
import { ATTENDANCE_CATEGORY, MAX_WALK_IN_CANDIDATES, MAX_WALK_IN_SEARCHES } from './types';
import { asRecord, nowMs } from './validate';
import { loadWindow, phaseOf } from './window';

/** A walk-in candidate: a name and an ID, nothing about eligibility (P-59). */
export interface Candidate {
  readonly personId: string;
  readonly displayName: string;
}

/**
 * Where the names come from (the platform adapter reads the unit's active workers). It returns
 * at most `limit` active workers of the unit whose display name contains `query`, leaving out
 * `exclude`, and nothing else about them.
 */
export interface WalkInDirectory {
  find(
    unit: { readonly orgId: string; readonly unitId: string },
    query: string,
    exclude: readonly string[],
    limit: number,
  ): Promise<readonly Candidate[]>;
}

export interface WalkInDeps extends AttendanceDeps {
  readonly directory: WalkInDirectory;
}

const cleanQuery = (q: unknown): string => {
  const text = typeof q === 'string' ? q.trim() : '';
  if (text.length < 2 || text.length > 40) throw invalidInput('Type 2 to 40 letters of a name.');
  return text;
};

/** Counts this host's search for this event: at most 10 (R-CHK-038); the 11th writes nothing. */
async function countSearch(scope: TxScope, path: string): Promise<void> {
  const raw = asRecord(await scope.tx.get<unknown>(path));
  const used = typeof raw?.['count'] === 'number' ? raw['count'] : 0;
  if (used >= MAX_WALK_IN_SEARCHES)
    throw new AttendanceError('RATE_LIMITED', 'Too many searches for this event.');
  scope.tx.set(path, { count: used + 1, updatedAt: scope.now().toISOString() });
}

async function logSearch(
  scope: TxScope,
  ctx: Ctx,
  eventPath: string,
  found: readonly Candidate[],
  n: number,
) {
  const write = { newId: scope.newId, now: scope.now, allowField: allowAttendanceField };
  const entry = {
    actorId: ctx.pid,
    action: 'attendance.walkInSearched',
    target: eventPath,
    categories: [ATTENDANCE_CATEGORY],
    after: { queryLength: n, count: found.length },
    ...(found.length === 0 ? {} : { subjectIds: found.map((c) => c.personId) }),
  };
  await record(scope.auditTx, ctx.orgId, entry, write);
  if (found.length === 0) return;
  const disclosure: Disclosure = {
    subjectIds: found.map((c) => c.personId),
    recipient: ctx.pid,
    recipientKind: 'school_official',
    basis: 'legitimate_educational_interest',
    purpose: 'list',
    categories: [ATTENDANCE_CATEGORY],
  };
  await recordRead(scope.auditTx, ctx, eventPath, disclosure, scope);
}

/**
 * The host of the event looks for a walk-in by name, from the moment check-in opens until the
 * event ends (P-59, T-69): 2 to 40 letters, at most 5 active workers of the unit, never the
 * event's own assignees. At most 10 searches per host per event. Each search is audited with the
 * query's LENGTH and the people returned as a `school_official` disclosure; the query text is
 * never stored or logged (R-CHK-038, L16-7).
 */
// @rule R-CHK-038
export async function walkInCandidates(
  rawCtx: unknown,
  eventPath: string,
  query: unknown,
  deps: WalkInDeps,
): Promise<readonly Candidate[]> {
  const ctx = checkCtx(rawCtx);
  const ref = parseEventPath(eventPath);
  const text = cleanQuery(query);
  return withRetry(deps.runtime, async (scope) => {
    const now = nowMs(scope.now);
    const event = await loadEvent(scope.tx, ref, eventPath);
    requireHostOf(ctx, { path: eventPath, hostIds: event.hostIds });
    const win = (await loadWindow(scope.tx, ref, event, now)).doc;
    if (phaseOf(win, now) === 'before')
      throw new AttendanceError(
        'CHECKIN_NOT_OPEN',
        'Walk-ins can be recorded once check-in opens.',
      );
    if (now >= event.endsAt)
      throw new AttendanceError('WINDOW_CLOSED', 'Walk-ins can be recorded while the event runs.');
    const taken = await assigneesOf(scope.tx, eventPath);
    await countSearch(scope, searchCountPathOf(ref, ctx.pid));
    const found = await deps.directory.find(ref, text, taken, MAX_WALK_IN_CANDIDATES);
    const shown = found.filter((c) => !taken.includes(c.personId)).slice(0, MAX_WALK_IN_CANDIDATES);
    await logSearch(scope, ctx, eventPath, shown, text.length);
    return shown;
  });
}

async function assigneesOf(tx: BookingTx, eventPath: string): Promise<string[]> {
  const rows = await tx.list<unknown>(`${eventPath}/slots`);
  const out: string[] = [];
  for (const row of rows) {
    const a = asRecord(await tx.get<unknown>(`${eventPath}/slots/${row.id}/private/assignment`));
    if (typeof a?.['assigneeId'] === 'string') out.push(a['assigneeId']);
  }
  return out;
}
