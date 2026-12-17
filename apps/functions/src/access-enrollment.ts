import { IdentityError, resolveSessionChecked, todayIn } from '@scheduler/engine-identity';
import { createBookingRecord } from '@scheduler/engine-booking';
import { parseUnitPath } from './access-queue';
import { writeTrail } from './audit-trail';
import type { HandlerDeps } from './audit-trail';
import type { AccessRuntimes } from './access-handlers';
import { splitRequest } from './access-handlers';
import { requireUnitRole } from './access-guard';

const MAX_OFFERINGS = 200;
const ID = /^[A-Za-z0-9_-]{1,64}$/;

/** The yes/no match record Import also writes (category `enrollment`, stored only under the person). */
const enrollmentDoc = (orgId: string, pid: string, id: string) =>
  `orgs/${orgId}/people/${pid}/enrollments/${id}`;

export interface EnrollmentAnswered {
  readonly termId: string;
  /** False when the person had answered before: nothing changed. */
  readonly recorded: boolean;
}

function offeringIds(rest: Record<string, unknown>): string[] {
  const ids = rest['offeringIds'];
  const ok =
    Object.keys(rest).length === 1 &&
    Array.isArray(ids) &&
    ids.length <= MAX_OFFERINGS &&
    ids.every((i) => typeof i === 'string' && ID.test(i));
  if (!ok) throw new IdentityError('INVALID_INPUT', 'The request is not valid.');
  return [...new Set(ids as string[])];
}

/** Today's offerings must include every course the person says yes to; anything else is refused. */
async function currentOrRefuse(
  rt: AccessRuntimes,
  unitPath: string,
  zone: string,
  nowMs: number,
  yes: readonly string[],
) {
  const current = await rt.source.currentOfferings(unitPath, todayIn(nowMs, zone));
  if (current === null || !yes.every((id) => current.ids.includes(id)))
    throw new IdentityError('INVALID_INPUT', 'The request is not valid.');
  return current;
}

/** Legal LB-2: only a temporary proctor answers; a regular ISA's courses come from Import. */
async function requireTemporary(deps: HandlerDeps, unitPath: string, pid: string): Promise<void> {
  const m = await deps.tx.get<{ workerAccess?: { kind?: string } }>(
    `${unitPath}/memberships/${pid}`,
  );
  if (m?.workerAccess?.kind !== 'temporary')
    throw new IdentityError('NOT_AUTHORIZED', 'You do not have access to this.');
}

/** The asked list (so a later course is asked again) and the booking record with the yes matches. */
async function saveAnswer(
  deps: HandlerDeps,
  person: string,
  termId: string,
  yes: readonly string[],
  asked: readonly string[],
): Promise<void> {
  const now = deps.now().toISOString();
  const prior = await deps.tx.get<{ offeringIds?: string[] }>(
    `${person}/enrollmentAnswers/${termId}`,
  );
  deps.tx.set(`${person}/enrollmentAnswers/${termId}`, {
    offeringIds: [...new Set([...(prior?.offeringIds ?? []), ...asked])],
    category: 'enrollment',
    updatedAt: now,
  });
  const booking = `${person}/booking/${termId}`;
  const had = await deps.tx.get<{ enrolledOfferingIds?: string[] }>(booking);
  if (had === undefined) {
    const imported = { busyIntervals: [], enrolledOfferingIds: [...yes] };
    await createBookingRecord(deps.tx, person, termId, imported, deps.now);
  } else
    deps.tx.set(booking, {
      ...had,
      enrolledOfferingIds: [...new Set([...(had.enrolledOfferingIds ?? []), ...yes])],
    });
}

/** Writes the yes matches and the booking record that lifts ENROLLMENT_UNANSWERED. */
async function record(
  deps: HandlerDeps,
  at: { orgId: string; unitId: string; pid: string; termId: string },
  yes: readonly string[],
  asked: readonly string[],
): Promise<void> {
  const now = deps.now().toISOString();
  for (const id of yes)
    deps.tx.set(enrollmentDoc(at.orgId, at.pid, id), {
      orgId: at.orgId,
      unitId: at.unitId,
      termId: at.termId,
      offeringId: id,
      category: 'enrollment',
      updatedAt: now,
      updatedBy: at.pid,
    });
  const person = `orgs/${at.orgId}/people/${at.pid}`;
  await saveAnswer(deps, person, at.termId, yes, asked);
  const entry = {
    actorId: at.pid,
    action: 'access.enrollmentAnswered',
    target: person,
    before: null,
    after: { termId: at.termId },
    at: now,
  };
  await writeTrail(deps, at.orgId, { audit: [entry], events: [] });
}

/**
 * Callable `access.answerEnrollment` (L14-2): a temporary proctor says which of the unit's
 * courses this term they are enrolled in ("None of these" is an empty list). Only the yes
 * matches are stored, under the person, and nobody else ever reads or enters them. The answer
 * creates the booking record, which lifts `ENROLLMENT_UNANSWERED`. It is once: a second call
 * changes nothing.
 */
// @rule R-ACC-037
export async function accessAnswerEnrollment(
  rawToken: unknown,
  data: unknown,
  rt: AccessRuntimes,
): Promise<EnrollmentAnswered> {
  const { unitPath, rest } = splitRequest(data);
  const yes = offeringIds(rest);
  const { orgId, unitId } = parseUnitPath(unitPath);
  return rt.identity.transact(async (deps) => {
    const ctx = await resolveSessionChecked(rawToken, deps);
    requireUnitRole(ctx, unitPath, 'worker');
    await requireTemporary(deps, unitPath, ctx.pid);
    const zone = await rt.source.zoneOf(orgId);
    const now = deps.now().getTime();
    const current = await currentOrRefuse(rt, unitPath, zone, now, yes);
    const { termId } = current;
    const answered = await deps.tx.get<{ offeringIds?: string[] }>(
      `orgs/${orgId}/people/${ctx.pid}/enrollmentAnswers/${termId}`,
    );
    const asked = current.ids;
    if (answered !== undefined && asked.every((id) => answered.offeringIds?.includes(id)))
      return { termId, recorded: false };
    await record(deps, { orgId, unitId, pid: ctx.pid, termId }, yes, asked);
    return { termId, recorded: true };
  });
}
