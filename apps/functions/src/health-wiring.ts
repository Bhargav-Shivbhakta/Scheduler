import { randomUUID } from 'node:crypto';
import { getApps, initializeApp } from 'firebase-admin/app';
import { FieldPath, getFirestore } from 'firebase-admin/firestore';
import type { Firestore } from 'firebase-admin/firestore';
import type { HealthRuntime, HealthTx, OrgSource } from '@scheduler/engine-health';
import { runInTransaction } from '@scheduler/platform-firebase';
import type { FirestoreDocTx } from '@scheduler/platform-firebase';
import { MAX_HOLDS } from './import-holds';

function database(): Firestore {
  if (getApps().length === 0) initializeApp();
  return getFirestore();
}

const newId = (): string => randomUUID().replaceAll('-', '');

/** The platform adapter's buffered transaction, narrowed to what the health engine uses. */
export function healthTx(t: FirestoreDocTx): HealthTx {
  return {
    get: (path) => t.get(path),
    set: (path, data) => t.set(path, data),
    create: (path, data) => t.create(path, data),
    listPage: (path, o) => t.listPage(path, o),
  } as HealthTx;
}

/** Each attempt gets a fresh scope and re-reads everything; data leaves only after the commit. */
export function realHealthRuntime(): HealthRuntime {
  const db = database();
  return {
    transact: (fn) =>
      runInTransaction(db, (raw) => fn({ tx: healthTx(raw), now: () => new Date(), newId })),
  };
}

const PAGE = 100;

/** Every organization, active or not (a pending one is recorded as skipped), a page at a time. */
export function firestoreOrgSource(): OrgSource {
  const db = database();
  return {
    async page(after) {
      const base = db.collection('orgs').orderBy(FieldPath.documentId());
      const snap = await (after === undefined ? base : base.startAfter(after)).limit(PAGE).get();
      const ids = snap.docs.map((d) => d.id);
      const last = ids[ids.length - 1];
      return snap.docs.length === PAGE && last !== undefined ? { ids, next: last } : { ids };
    },
  };
}

/**
 * True when every legal hold of the organization could be read: a page that fails, or more holds
 * than the import jobs accept, counts as unreadable and stops every deleting check (R-HLT-006).
 */
export function holdsReadable(): (orgId: string) => Promise<boolean> {
  const db = database();
  return async (orgId) => {
    let seen = 0;
    let after: string | undefined;
    for (;;) {
      const base = db.collection(`orgs/${orgId}/legalHolds`).orderBy(FieldPath.documentId());
      const snap = await (after === undefined ? base : base.startAfter(after)).limit(PAGE).get();
      seen += snap.docs.length;
      if (seen > MAX_HOLDS) return false;
      const last = snap.docs[snap.docs.length - 1];
      if (snap.docs.length < PAGE || last === undefined) return true;
      after = last.id;
    }
  };
}
