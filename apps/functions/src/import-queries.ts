import type { JobQuery, JobRef } from '@scheduler/engine-import';

const IMPORTS = /^orgs\/([^/]+)\/units\/([^/]+)\/imports\/([^/]+)$/;

/** One store query: jobs in one status, filtered on one field, with `limit` applied AFTER both filters. */
export interface JobFind {
  readonly status: string;
  readonly field: 'expiresAt' | 'fileRef' | 'updatedAt';
  readonly op: '<' | '>';
  readonly value: string;
  /** Only jobs whose `deferredUntil` is at or before this time (held and blocked jobs wait). */
  readonly notDeferredAt: string;
  readonly limit: number;
}

/** Returns the document paths of matching jobs (a collection-group query in production). */
export interface JobStore {
  find(q: JobFind): Promise<readonly string[]>;
}

function refOf(path: string): JobRef[] {
  const m = IMPORTS.exec(path);
  return m === null
    ? []
    : [{ orgId: m[1] as string, unitId: m[2] as string, importId: m[3] as string }];
}

async function across(
  store: JobStore,
  statuses: readonly string[],
  q: Omit<JobFind, 'status'>,
): Promise<JobRef[]> {
  const out: JobRef[] = [];
  for (const status of statuses) {
    if (out.length >= q.limit) break;
    const paths = await store.find({ ...q, status, limit: q.limit - out.length });
    out.push(...paths.flatMap(refOf));
  }
  return out;
}

/**
 * The sweep's three questions. Each asks the store for one status at a time and filters on a
 * date or file field in the query itself (composite indexes), so finished jobs never fill a
 * page ahead of waiting ones (T-54 (4)). Final states clear `expiresAt`, which also keeps them
 * out of the `expiresAt` query.
 */
export function jobQuery(store: JobStore): JobQuery {
  return {
    expired: (nowIso, limit) =>
      across(store, ['staging', 'review'], {
        field: 'expiresAt',
        op: '<',
        value: nowIso,
        notDeferredAt: nowIso,
        limit,
      }),
    // `fileRef > ''` matches any stored path and never a cleared (null) one.
    filesLeft: (nowIso, limit) =>
      across(store, ['committed', 'refused', 'abandoned', 'failed'], {
        field: 'fileRef',
        op: '>',
        value: '',
        notDeferredAt: nowIso,
        limit,
      }),
    stuck: (olderThanIso, nowIso, limit) =>
      across(store, ['committing'], {
        field: 'updatedAt',
        op: '<',
        value: olderThanIso,
        notDeferredAt: nowIso,
        limit,
      }),
  };
}
