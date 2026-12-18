import type { TxScope } from '../booking';
import type { EventRef } from './paths';
import { writeTrail } from './trail';

/**
 * The walk-in has not given their own "not enrolled" yes for this course yet (P-42, R-EXM-044):
 * the host may still record them, the walk-in is asked to confirm in the app, and approval waits.
 */
// @rule R-EXM-044
export async function askToConfirm(
  scope: TxScope,
  ref: EventRef,
  personId: string,
  actorId: string,
): Promise<void> {
  const eventPath = `orgs/${ref.orgId}/units/${ref.unitId}/events/${ref.eventId}`;
  await writeTrail(scope, ref.orgId, {
    actorId,
    action: 'attendance.walkInNeedsConfirmation',
    target: eventPath,
    subjectId: personId,
    after: { eventPath, personId },
    event: { type: 'attendance.walkInNeedsConfirmation', payload: { eventPath, personId } },
  });
}
