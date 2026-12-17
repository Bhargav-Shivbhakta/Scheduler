import type { Firestore } from 'firebase-admin/firestore';

const OUTBOX = /^orgs\/([^/]+)\/outbox\/([^/]+)$/;
const JOB = /^orgs\/([^/]+)\/notificationJobs\/([^/]+)$/;

export interface DocRef {
  readonly orgId: string;
  readonly id: string;
}

function limitOf(limit: number): number {
  if (!Number.isSafeInteger(limit) || limit < 1) throw new Error('INVALID_LIMIT: 1 or more');
  return limit;
}

function refsOf(docs: readonly { ref: { path: string } }[], pattern: RegExp): DocRef[] {
  return docs.map((d) => {
    const m = pattern.exec(d.ref.path);
    if (!m) throw new Error('UNEXPECTED_PATH');
    return { orgId: m[1] as string, id: m[2] as string };
  });
}

/**
 * Outbox messages that are due: `queued` or `sending` with `sendAfter` at or before now, oldest
 * first, capped (one collection-group query; needs the (status, sendAfter) index). While a
 * message is `sending` its `sendAfter` is the lease end, so an expired lease is due again.
 */
export function createOutboxIndex(db: Firestore) {
  return {
    async listDue(nowIso: string, limit: number): Promise<readonly DocRef[]> {
      const snap = await db
        .collectionGroup('outbox')
        .where('status', 'in', ['queued', 'sending'])
        .where('sendAfter', '<=', nowIso)
        .orderBy('sendAfter', 'asc')
        .limit(limitOf(limit))
        .get();
      return refsOf(snap.docs, OUTBOX);
    },
  };
}

/** Messages in a final state, last changed at or before the cutoff (needs the (status, updatedAt) index). */
export function createOutboxRetentionIndex(db: Firestore) {
  return {
    async listExpired(cutoffIso: string, limit: number): Promise<readonly DocRef[]> {
      const snap = await db
        .collectionGroup('outbox')
        .where('status', 'in', ['sent', 'suppressed', 'failed', 'cancelled'])
        .where('updatedAt', '<=', cutoffIso)
        .orderBy('updatedAt', 'asc')
        .limit(limitOf(limit))
        .get();
      return refsOf(snap.docs, OUTBOX);
    },
  };
}

/** Fan-out jobs that are not done, oldest first, capped (needs the (done, createdAt) index). */
export function createJobIndex(db: Firestore) {
  return {
    async listOpen(limit: number): Promise<readonly DocRef[]> {
      const snap = await db
        .collectionGroup('notificationJobs')
        .where('done', '==', false)
        .orderBy('createdAt', 'asc')
        .limit(limitOf(limit))
        .get();
      return refsOf(snap.docs, JOB);
    },
  };
}

const DEVICE = /^orgs\/([^/]+)\/people\/([^/]+)\/devices\/([^/]+)$/;

/** Device records past their expiry, oldest first, capped (single-field collection-group index). */
export function createDeviceIndex(db: Firestore) {
  return {
    async listExpired(
      nowIso: string,
      limit: number,
    ): Promise<readonly { orgId: string; pid: string; slot: string }[]> {
      const snap = await db
        .collectionGroup('devices')
        .where('expiresAt', '<=', nowIso)
        .orderBy('expiresAt', 'asc')
        .limit(limitOf(limit))
        .get();
      return snap.docs.map((d) => {
        const m = DEVICE.exec(d.ref.path);
        if (!m) throw new Error('UNEXPECTED_PATH');
        return { orgId: m[1] as string, pid: m[2] as string, slot: m[3] as string };
      });
    },
  };
}
