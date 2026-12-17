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
  ImportRuntime,
  JobQuery,
  JobRef,
} from '@scheduler/engine-import';
import { FirebaseAuthPort, runInTransaction } from '@scheduler/platform-firebase';
import type { FirestoreDocTx } from '@scheduler/platform-firebase';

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

/**
 * No faculty-ID source is decided yet, so nothing matches and every instructor becomes an
 * "unmatched instructor" issue the admin assigns by hand. It fails safe: no ID is stored.
 */
export const emptyDirectory: FacultyDirectory = {
  emailsFor: () => Promise.resolve(new Map()),
};

export function realImportDeps(): ImportDeps {
  return {
    runtime: realImportRuntime(),
    files: realFileStore(),
    directory: emptyDirectory,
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
