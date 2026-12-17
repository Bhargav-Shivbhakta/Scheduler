import { getAuth } from 'firebase-admin/auth';
import type { Firestore } from 'firebase-admin/firestore';
import type { PurgePort } from './purge';

/** Where the live-only purge steps run: the trial tenant, not the project's default tenant. */
export interface TenantInfo {
  readonly tenantId: string;
}

/**
 * The real database behind `PurgePort`. Each page is `recursiveDelete` on at most `limit`
 * documents, so a subcollection under a person (devices, feed tokens) goes with it. Counts only
 * leave this module; nothing here logs a document.
 */
export function firestorePurgePort(db: Firestore, tenant: TenantInfo): PurgePort {
  return {
    async collections(orgPath) {
      const refs = await db.doc(orgPath).listCollections();
      return refs.map((r) => r.id);
    },
    async deletePage(collectionPath, limit) {
      const snap = await db.collection(collectionPath).limit(limit).get();
      await Promise.all(snap.docs.map((d) => db.recursiveDelete(d.ref)));
      return snap.size;
    },
    async deleteDoc(path) {
      const ref = db.doc(path);
      const exists = (await ref.get()).exists;
      await db.recursiveDelete(ref);
      return exists;
    },
    async legalHold(orgPath) {
      // Fail closed: a read error rejects, and the purge stops.
      const hold = await db.doc(`${orgPath}/holds/legal`).get();
      const anyHold = await db.collection(`${orgPath}/legalHolds`).limit(1).get();
      return hold.exists || !anyHold.empty;
    },
    async deleteTenantData() {
      return { authUsers: await deleteTenantUsers(tenant.tenantId), tokens: 0, objects: 0 };
    },
    async writeDestruction(id, record) {
      await db.doc(`system/trialDestruction/records/${id}`).set(record);
    },
    async markRehearsed(at) {
      await db.doc('system/trialGate').set({ purgeRehearsedAt: at }, { merge: true });
    },
  };
}

/** Deletes every Auth user of the trial tenant, 1000 at a time; returns how many. */
async function deleteTenantUsers(tenantId: string): Promise<number> {
  const tenantAuth = getAuth().tenantManager().authForTenant(tenantId);
  let total = 0;
  for (;;) {
    const page = await tenantAuth.listUsers(1000);
    if (page.users.length === 0) return total;
    await tenantAuth.deleteUsers(page.users.map((u) => u.uid));
    total += page.users.length;
  }
}
