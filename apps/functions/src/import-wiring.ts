import { randomUUID } from 'node:crypto';
import { getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { FieldPath, getFirestore } from 'firebase-admin/firestore';
import type { Firestore } from 'firebase-admin/firestore';
import { getStorage } from 'firebase-admin/storage';
import { identityPort } from '@scheduler/engine-import';
import type { FileStore, ImportDeps, ImportRuntime, JobQuery } from '@scheduler/engine-import';
import { FirebaseAuthPort, runInTransaction } from '@scheduler/platform-firebase';
import type { FirestoreDocTx } from '@scheduler/platform-firebase';
import { fileStore } from './import-files';
import type { BucketLike } from './import-files';
import { legalHolds } from './import-holds';
import type { HoldsSource } from './import-holds';
import type { DueSource } from './import-jobs';
import { jobQuery } from './import-queries';

const newId = (): string => randomUUID().replaceAll('-', '');

function database(): Firestore {
  if (getApps().length === 0) initializeApp();
  return getFirestore();
}

/** The engine's transaction view over the platform adapter (a bounded `list`). */
function importTx(t: FirestoreDocTx) {
  return {
    get: (path: string) => t.get(path),
    set: (path: string, data: object) => t.set(path, data),
    delete: (path: string) => t.delete(path),
    list: (path: string, limit: number) => t.listPage(path, { limit }),
    listWhere: (path: string, field: string, equals: string, limit: number) =>
      t.listPage(path, { where: { field, equals }, limit }),
    listMemberships: (orgId: string, pid: string) => t.listMemberships(orgId, pid),
  } as never;
}

export function realImportRuntime(): ImportRuntime {
  const db = database();
  const auth = new FirebaseAuthPort(getAuth());
  return {
    async transact(fn) {
      let hooks: (() => Promise<void>)[] = [];
      const result = await runInTransaction(db, (raw) => {
        hooks = []; // a retried transaction starts over
        const now = () => new Date();
        const tx = importTx(raw);
        const afterCommit = (hook: () => Promise<void>) => void hooks.push(hook);
        return fn({
          tx,
          auditTx: raw,
          identity: { tx: raw, auth, afterCommit, now, newId },
          now,
          newId,
        });
      });
      await Promise.allSettled(hooks.map((hook) => hook()));
      return result;
    },
  };
}

/** The dedicated import bucket (never the default one); its name comes from the environment. */
export function importBucketName(env: NodeJS.ProcessEnv = process.env): string {
  const name = env['IMPORT_BUCKET'];
  if (name === undefined || !/^[a-z0-9][a-z0-9._-]{2,221}$/.test(name))
    throw new Error('IMPORT_BUCKET is not set to a bucket name.');
  return name;
}

/** Private files: the import bucket is closed to every client; only this service touches it. */
export function realFileStore(): FileStore {
  return fileStore(() => (database(), getStorage().bucket(importBucketName())) as BucketLike);
}

export function realImportDeps(): ImportDeps {
  return {
    runtime: realImportRuntime(),
    files: realFileStore(),
    holds: legalHolds(realHoldsSource()),
    identity: identityPort,
  };
}

/** Collection-group queries on `imports`: status plus one date or file field (composite indexes). */
export function realJobQuery(): JobQuery {
  const db = database();
  return jobQuery({
    async find(q) {
      const snap = await db
        .collectionGroup('imports')
        .where('status', '==', q.status)
        .where(q.field, q.op, q.value)
        .limit(q.limit)
        .get();
      return snap.docs.map((d) => d.ref.path);
    },
  });
}

/** `orgs/{o}/legalHolds` a page at a time. Nothing in the collection means no holds. */
export function realHoldsSource(): HoldsSource {
  const db = database();
  return {
    async page(orgId, afterId, limit) {
      const base = db.collection(`orgs/${orgId}/legalHolds`).orderBy(FieldPath.documentId());
      const snap = await (afterId === null ? base : base.startAfter(afterId)).limit(limit).get();
      return snap.docs.map((d) => ({ id: d.id, data: d.data() }));
    },
  };
}

const DUE = /^orgs\/([^/]+)\/units\/([^/]+)\/removalsDue\/[^/]+$/;
/** Parked removals whose term has started: one query on `dueOn` (single-field exemption). */
export function realDueSource(): DueSource {
  const db = database();
  return {
    async due(todayIso, limit) {
      const snap = await db
        .collectionGroup('removalsDue')
        .where('dueOn', '<=', todayIso)
        .limit(limit)
        .get();
      return snap.docs.flatMap((d) => {
        const m = DUE.exec(d.ref.path);
        const termId = d.data()['termId'];
        return m === null || typeof termId !== 'string'
          ? []
          : [{ orgId: m[1] as string, unitId: m[2] as string, termId }];
      });
    },
  };
}
