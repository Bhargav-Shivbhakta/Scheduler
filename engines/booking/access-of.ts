import { parseWorkerAccess } from '../identity';
import { recordInvalid } from './errors';
import { personPathOf } from './paths';
import type { ReadOnlyTx } from './ports';
import type { Env } from './load';

/** A non-member has no window; the member check refuses before the window is read. */
const NO_ACCESS = { access: { startsAt: 0, endsAt: 1 }, kind: null } as const;

/** The window of a worker membership, read fail closed: a worker without a valid one is RECORD_INVALID (R-ACC-030). */
export function accessOf(member: Record<string, unknown> | undefined, isMember: boolean) {
  if (!isMember) return NO_ACCESS;
  try {
    const a = parseWorkerAccess(member?.['workerAccess']);
    const access = { startsAt: Date.parse(a.startsAt), endsAt: Date.parse(a.endsAt) };
    return { access, kind: a.kind } as const;
  } catch {
    throw recordInvalid('membership');
  }
}

/**
 * Has this temporary worker answered the enrolment question for the course of this slot (L14-2)?
 * The answer lists every course asked, so a course added to the term later is asked again, even
 * when a booking record already exists.
 */
// @rule R-ACC-037
export async function answeredFor(
  tx: ReadOnlyTx,
  env: Env,
  pid: string,
  hasRecord: boolean,
): Promise<boolean> {
  if (!hasRecord) return false;
  const path = `${personPathOf(env.ref.orgId, pid)}/enrollmentAnswers/${env.offering.termId}`;
  const doc = (await tx.get<unknown>(path)) as { offeringIds?: unknown } | undefined;
  const asked = doc?.offeringIds;
  return Array.isArray(asked) && asked.includes(env.slot.offeringId);
}
