import { randomUUID } from 'node:crypto';
import { getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';
import type { Firestore } from 'firebase-admin/firestore';
import { getStorage } from 'firebase-admin/storage';
import { identityPort } from '@scheduler/engine-import';
import type {
  FacultyDirectory,
  FileStore,
  ImportDeps,
  ImportHold,
  ImportRuntime,
  JobQuery,
  JobRef,
} from '@scheduler/engine-import';
import { FirebaseAuthPort, runInTransaction } from '@scheduler/platform-firebase';
import type { FirestoreDocTx } from '@scheduler/platform-firebase';
import { createMemoryDirectory } from './faculty-directory';
import type { DueSource } from './import-jobs';

const IMPORTS = /^orgs\/([^/]+)\/units\/([^/]+)\/imports\/([^/]+)$/;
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

/** Private files: the upload bucket is closed to every client; only this service reads it. */
export function realFileStore(): FileStore {
  const bucket = () => (database(), getStorage().bucket());
  return {
    async read(ref) {
      const [bytes] = await bucket().file(ref).download();
      return new Uint8Array(bytes);
    },
    async remove(ref) {
      await bucket().file(ref).delete({ ignoreNotFound: true });
    },
  };
}

/** One directory per process, so a faculty file uploaded in one request serves the next. */
const directory: FacultyDirectory = createMemoryDirectory();

export function realImportDeps(): ImportDeps {
  return {
    runtime: realImportRuntime(),
    files: realFileStore(),
    directory,
    identity: identityPort,
  };
}

/** Collection-group queries on `imports`; each filters on one field (single-field exemption). */
export function realJobQuery(): JobQuery {
  const db = database();
  const refs = async (field: string, op: '<' | '!=', value: string | null, limit: number) => {
    const snap = await db.collectionGroup('imports').where(field, op, value).limit(limit).get();
    const out: (JobRef & { status: string })[] = [];
    for (const d of snap.docs) {
      const m = IMPORTS.exec(d.ref.path);
      if (m === null) continue;
      const ref = { orgId: m[1] as string, unitId: m[2] as string, importId: m[3] as string };
      out.push({ ...ref, status: String(d.data()['status']) });
    }
    return out;
  };
  const only = (rows: readonly (JobRef & { status: string })[], statuses: readonly string[]) =>
    rows
      .filter((r) => statuses.includes(r.status))
      .map(({ orgId, unitId, importId }) => ({ orgId, unitId, importId }));
  return {
    expired: async (nowIso, limit) =>
      only(await refs('expiresAt', '<', nowIso, limit), ['staging', 'review']),
    filesLeft: async (limit) =>
      only(await refs('fileRef', '!=', null, limit), ['committed', 'refused', 'abandoned']),
    stuck: async (olderThanIso, limit) =>
      only(await refs('updatedAt', '<', olderThanIso, limit), ['committing']),
  };
}

/**
 * The organization's legal holds (T-23, T-46). Nothing in the collection means no holds; a read
 * that fails throws, and the sweep then skips that organization.
 */
export function realLegalHolds(): (orgId: string) => Promise<readonly ImportHold[]> {
  const db = database();
  return async (orgId) => {
    const snap = await db.collection(`orgs/${orgId}/legalHolds`).limit(500).get();
    return snap.docs.map((d) => {
      const h = d.data();
      return {
        ...(typeof h['category'] === 'string' ? { category: h['category'] } : {}),
        ...(typeof h['subjectId'] === 'string' ? { subjectId: h['subjectId'] } : {}),
      };
    });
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
