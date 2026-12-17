import { FieldPath, type Firestore } from 'firebase-admin/firestore';
import { cleanHold } from '@scheduler/engine-audit';
import type { HoldPort, OutboxHold } from '@scheduler/engine-notifications';

const PAGE = 200;
const MAX_HOLDS = 5000;

/**
 * Legal holds live at `orgs/{org}/legalHolds/{id}` with `{category?, subjectId?, unitId?}`. Each
 * is parsed by Audit's `cleanHold`, which refuses a hold it does not understand. They are read in
 * pages of 200, up to 5000; one more throws. Any throw makes the sweep skip the organization with
 * an ops alert (fail closed): a record we cannot be sure about is never deleted (R-NOT-042).
 */
// @rule R-NOT-042
export function createHoldPort(db: Firestore): HoldPort {
  return {
    async holdsOf(orgId) {
      const out: OutboxHold[] = [];
      let after: string | undefined;
      for (;;) {
        let q = db
          .collection(`orgs/${orgId}/legalHolds`)
          .orderBy(FieldPath.documentId())
          .limit(PAGE);
        if (after !== undefined) q = q.startAfter(after);
        const snap = await q.get();
        for (const d of snap.docs) {
          const { category, subjectId, unitId } = cleanHold({ holdId: d.id, ...d.data() });
          out.push({
            ...(category !== undefined ? { category } : {}),
            ...(subjectId !== undefined ? { subjectId } : {}),
            ...(unitId !== undefined ? { unitId } : {}),
          });
          if (out.length > MAX_HOLDS) throw new Error('too many legal holds to read');
        }
        if (snap.docs.length < PAGE) return out;
        after = snap.docs[snap.docs.length - 1]?.id;
      }
    },
  };
}
