import type { Firestore } from 'firebase-admin/firestore';
import { parseEventPath } from '@scheduler/engine-notifications';

/**
 * Whether the Mark present a notice reports still stands: the person's record still holds that
 * confirmation. An undone one leaves no record or another confirmation (R-CHK-047, P-54).
 */
export async function confirmationStands(
  db: Firestore,
  orgId: string,
  data: Record<string, unknown>,
  pid: string,
): Promise<boolean> {
  const id = data['confirmationId'];
  if (typeof id !== 'string') return true;
  const ref = parseEventPath(String(data['path']));
  if (ref.orgId !== orgId) return false;
  const doc = (
    await db.doc(`orgs/${orgId}/units/${ref.unitId}/checkins/${ref.eventId}_${pid}`).get()
  ).data();
  return (doc?.['confirmation'] as { id?: unknown } | undefined)?.id === id;
}
