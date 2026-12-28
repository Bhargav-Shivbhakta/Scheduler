import { randomUUID } from 'node:crypto';
import { getApps, initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import type { Firestore } from 'firebase-admin/firestore';
import { getStorage } from 'firebase-admin/storage';
import type { EventLister, ExportStore, ReadySource } from '@scheduler/engine-reporting';
import { runInTransaction, runSnapshot } from '@scheduler/platform-firebase';
import { engineTx } from './booking-wiring';
import type { ReportRuntime } from './reports-handlers';

function database(): Firestore {
  if (getApps().length === 0) initializeApp();
  return getFirestore();
}

export const newReportId = (): string => randomUUID().replaceAll('-', '');

/** Reports run in one Firestore transaction; every attempt re-reads, and data leaves only after commit. */
export function realReportRuntime(): ReportRuntime {
  const db = database();
  return {
    transact: (fn) =>
      runInTransaction(db, (raw) => {
        const tx = engineTx(raw);
        const hoursTx = {
          get: (path: string) => raw.get(path),
          set: () => {
            throw new Error('A report never writes.');
          },
          list: (path: string, limit: number) => raw.list(path, limit),
          listMemberships: (orgId: string, pid: string) => raw.listMemberships(orgId, pid),
        };
        return fn({
          tx,
          hoursTx: hoursTx as never,
          auditTx: raw,
          now: () => new Date(),
          newId: newReportId,
        });
      }),
    snapshot: (fn) => runSnapshot(db, (r) => fn({ get: (p) => r.get(p) })),
  };
}

/** Events of a unit that start in a range, oldest first, one page at a time. A hint read outside any transaction. */
export function firestoreEventLister(): EventLister {
  const db = database();
  return async (unitPath, range, afterId, limit) => {
    let q = db
      .collection(`${unitPath}/events`)
      .where('startsAt', '>=', new Date(range.fromMs).toISOString())
      .where('startsAt', '<', new Date(range.toMs).toISOString())
      .orderBy('startsAt');
    if (afterId !== undefined)
      q = q.startAfter(await db.doc(`${unitPath}/events/${afterId}`).get());
    const docs = (await q.limit(limit + 1).get()).docs;
    const ids = docs.slice(0, limit).map((d) => d.id);
    const last = ids[ids.length - 1];
    return docs.length > limit && last !== undefined ? { ids, next: last } : { ids };
  };
}

const PAGE = 100;

/** Active organizations and units for the ready job, and a count of a unit's events (no personal data). */
export function firestoreReadySource(): ReadySource {
  const db = database();
  const page = async (col: string, after: string | undefined) => {
    let q = db.collection(col).where('status', '==', 'active').orderBy('__name__');
    if (after !== undefined) q = q.startAfter(after);
    const docs = (await q.limit(PAGE).get()).docs;
    const last = docs[docs.length - 1];
    return docs.length === PAGE && last !== undefined
      ? { ids: docs.map((d) => d.id), next: last.id }
      : { ids: docs.map((d) => d.id) };
  };
  return {
    orgIds: (after) => page('orgs', after),
    unitIds: (orgId, after) => page(`orgs/${orgId}/units`, after),
    async eventCount(unitPath, fromMs, toMs) {
      const q = db
        .collection(`${unitPath}/events`)
        .where('startsAt', '>=', new Date(fromMs).toISOString())
        .where('startsAt', '<', new Date(toMs).toISOString());
      return (await q.count().get()).data().count;
    },
  };
}

/**
 * The private bucket behind exports (R13-5 a): created with versioning off, soft delete off and
 * public access prevented (see `platform/firebase/reports-bucket.md`). Links are v4 signed URLs
 * that force a download under the file name given.
 */
function saveOptions(fileName: string) {
  return {
    resumable: false,
    contentType: 'text/csv; charset=utf-8',
    metadata: {
      contentDisposition: `attachment; filename="${fileName}"`,
      cacheControl: 'no-store',
    },
  };
}

export function bucketStore(bucketName: string): ExportStore {
  const bucket = () => {
    database();
    return getStorage().bucket(bucketName);
  };
  return {
    async put(name, text, meta) {
      await bucket().file(name).save(text, saveOptions(meta.fileName));
    },
    async signedUrl(name, fileName, expiresAtMs) {
      const [url] = await bucket()
        .file(name)
        .getSignedUrl({
          version: 'v4',
          action: 'read',
          expires: expiresAtMs,
          responseDisposition: `attachment; filename="${fileName}"`,
        });
      return url;
    },
    async list(prefix, limit, after) {
      const [files, next] = await bucket().getFiles({
        prefix,
        maxResults: limit,
        autoPaginate: false,
        ...(after === undefined ? {} : { pageToken: after }),
      });
      const objects = files
        .map((f) => ({ name: f.name, createdAt: Date.parse(String(f.metadata.timeCreated)) }))
        .filter((o) => !Number.isNaN(o.createdAt));
      const token = (next as { pageToken?: string } | null | undefined)?.pageToken;
      return { objects, next: token };
    },
    async remove(name) {
      await bucket().file(name).delete({ ignoreNotFound: true });
    },
  };
}
