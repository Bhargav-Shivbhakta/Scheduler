import { getAuth } from 'firebase-admin/auth';
import type { Firestore } from 'firebase-admin/firestore';
import type { TrialErasePort } from './trial-jobs';

export const REMOVED_TESTER = 'removed-tester';
const PAGE = 300;

/**
 * The real data behind `runTrialErase`. Only this tester's own records are touched: their
 * Identity Platform user in the trial tenant, their outbox entries, and their ID inside audit
 * entries (replaced by the placeholder; the entries stay, TR-5, L3-12). Counts only leave here.
 */
export function createTrialErasePort(db: Firestore, tenantId: string): TrialErasePort {
  return {
    deletePersonTree: (orgId, pid) => db.recursiveDelete(db.doc(`orgs/${orgId}/people/${pid}`)),
    async deleteAuthUser(uid) {
      const auth = getAuth().tenantManager().authForTenant(tenantId);
      const found = await auth.getUser(uid).then(
        () => true,
        () => false,
      );
      if (found) await auth.deleteUser(uid);
      return found ? 1 : 0;
    },
    async scrub(orgId, pid) {
      return {
        outbox: await dropOutbox(db, orgId, pid),
        audit: await placeholderAudit(db, orgId, pid),
      };
    },
  };
}

async function dropOutbox(db: Firestore, orgId: string, pid: string): Promise<number> {
  let n = 0;
  for (;;) {
    const page = await db
      .collection(`orgs/${orgId}/outbox`)
      .where('recipientId', '==', pid)
      .limit(PAGE)
      .get();
    await Promise.all(page.docs.map((d) => d.ref.delete()));
    n += page.size;
    if (page.size < PAGE) return n;
  }
}

/** Replaces the pid as actor, in subjects and in the target path; each entry is counted once. */
async function placeholderAudit(db: Firestore, orgId: string, pid: string): Promise<number> {
  const seen = new Set<string>();
  const audit = db.collection(`orgs/${orgId}/audit`);
  for (const q of [
    audit.where('actorId', '==', pid),
    audit.where('subjectIds', 'array-contains', pid),
  ]) {
    for (;;) {
      const page = await q.limit(PAGE).get();
      await Promise.all(page.docs.map((d) => rewrite(d, pid, seen)));
      if (page.size < PAGE) break;
    }
  }
  return seen.size;
}

async function rewrite(
  d: FirebaseFirestore.QueryDocumentSnapshot,
  pid: string,
  seen: Set<string>,
): Promise<void> {
  const e = d.data() as { actorId?: string; target?: string; subjectIds?: string[] };
  const swap = (v: string) => v.split(pid).join(REMOVED_TESTER);
  await d.ref.update({
    ...(e.actorId === undefined ? {} : { actorId: e.actorId === pid ? REMOVED_TESTER : e.actorId }),
    ...(e.target === undefined ? {} : { target: swap(e.target) }),
    ...(e.subjectIds === undefined
      ? {}
      : { subjectIds: e.subjectIds.map((s) => (s === pid ? REMOVED_TESTER : s)) }),
  });
  seen.add(d.id);
}
