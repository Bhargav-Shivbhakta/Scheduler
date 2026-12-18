import type { Firestore } from 'firebase-admin/firestore';
import { parseEventPath } from '@scheduler/engine-notifications';

/**
 * Whether the Mark present a notice reports still stands: the person's record still holds that
 * confirmation. An undone one leaves no record or another confirmation (R-CHK-047, P-54). A
 * coordinator's confirmation of a not-run event (`admin_confirm`) has no id and no undo: it
 * stands while the record still shows that method and a present status (M1, T-82).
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
  if (doc?.['method'] === 'admin_confirm' && doc['status'] === 'present') return true;
  return (doc?.['confirmation'] as { id?: unknown } | undefined)?.id === id;
}
