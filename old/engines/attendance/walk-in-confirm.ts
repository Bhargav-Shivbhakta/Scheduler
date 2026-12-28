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
  who: { readonly personId: string; readonly expiresAt: string },
  actorId: string,
): Promise<void> {
  const unit = `orgs/${ref.orgId}/units/${ref.unitId}`;
  const eventPath = `${unit}/events/${ref.eventId}`;
  // `checkWalkIn` has just read and validated both, so these reads cannot be empty.
  const event = (await scope.tx.get<unknown>(eventPath)) as { offeringId: string };
  const offeringPath = `${unit}/offerings/${event.offeringId}`;
  const offering = (await scope.tx.get<unknown>(offeringPath)) as { termId: string };
  await writeTrail(scope, ref.orgId, {
    actorId,
    action: 'attendance.walkInNeedsConfirmation',
    target: eventPath,
    subjectId: who.personId,
    after: { eventPath, personId: who.personId },
    event: {
      type: 'attendance.walkInNeedsConfirmation',
      payload: {
        eventPath,
        personId: who.personId,
        expiresAt: who.expiresAt,
        offeringPath,
        termId: offering.termId,
      },
    },
  });
}
