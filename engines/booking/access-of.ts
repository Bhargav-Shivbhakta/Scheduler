import { parseWorkerAccess } from '../identity';
import { recordInvalid } from './errors';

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
