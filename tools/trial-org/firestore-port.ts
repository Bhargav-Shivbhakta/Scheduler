import { getAuth } from 'firebase-admin/auth';
import { getStorage } from 'firebase-admin/storage';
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
    ...ownData(db, tenant),
    ...ownRecords(db),
    async writeDestruction(id, record) {
      await db.doc(`system/trialDestruction/records/${id}`).set(record);
    },
    async markRehearsed(at) {
      await db.doc('system/trialGate').set({ purgeRehearsedAt: at }, { merge: true });
    },
  };
}

/** Deletes exactly these Auth users of the trial tenant, 1000 at a time; returns how many existed. */
async function deleteUsers(tenantId: string, uids: readonly string[]): Promise<number> {
  const tenantAuth = getAuth().tenantManager().authForTenant(tenantId);
  let deleted = 0;
  for (let i = 0; i < uids.length; i += 1000) {
    const result = await tenantAuth.deleteUsers(uids.slice(i, i + 1000) as string[]);
    deleted += result.successCount;
  }
  return deleted;
}

/** Export and upload files live in the private buckets under the org's ID; count then delete. */
async function deleteOrgObjects(orgId: string, env: NodeJS.ProcessEnv): Promise<number> {
  let n = 0;
  for (const name of [env['REPORTS_BUCKET'], env['IMPORT_BUCKET']]) {
    if (name === undefined || name === '') continue;
    for (const prefix of [`orgs/${orgId}/`, `${orgId}/`]) {
      const [files] = await getStorage().bucket(name).getFiles({ prefix });
      await Promise.all(files.map((f) => f.delete({ ignoreNotFound: true })));
      n += files.length;
    }
  }
  return n;
}

/** What the purge reads from the org's own data: its people, allow list and devices, and its files. */
function ownData(
  db: Firestore,
  tenant: TenantInfo,
): Pick<PurgePort, 'authUidsOf' | 'deleteAuthUsers'> {
  return {
    async authUidsOf(orgPath) {
      const people = await db.collection(`${orgPath}/people`).select('authUid').get();
      return people.docs.flatMap((d) => {
        const uid = (d.data() as { authUid?: unknown }).authUid;
        return typeof uid === 'string' && uid !== '' ? [uid] : [];
      });
    },
    async deleteAuthUsers(uids) {
      return deleteUsers(tenant.tenantId, uids);
    },
  };
}

/** The link-send records of the org's own allow list, its devices and its files. */
function ownRecords(
  db: Firestore,
): Pick<PurgePort, 'allowHmacs' | 'deleteLinkSends' | 'countDevices' | 'deleteObjects'> {
  return {
    async allowHmacs(orgPath) {
      const refs = await db.collection(`${orgPath}/trialAllow`).select().get();
      return refs.docs.map((d) => d.id);
    },
    async deleteLinkSends(hmacs) {
      let n = 0;
      for (const id of hmacs) {
        const ref = db.doc(`system/trialLinkSends/${id}`);
        if ((await ref.get()).exists) {
          await ref.delete();
          n += 1;
        }
      }
      return n;
    },
    async countDevices(orgPath) {
      let n = 0;
      const people = await db.collection(`${orgPath}/people`).select().get();
      for (const person of people.docs) {
        const devices = await person.ref.collection('devices').count().get();
        n += devices.data().count;
      }
      return n;
    },
    async deleteObjects(orgId) {
      return deleteOrgObjects(orgId, process.env);
    },
  };
}
