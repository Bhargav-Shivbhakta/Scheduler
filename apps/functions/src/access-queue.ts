import { createHash } from 'node:crypto';
import { enqueue } from '@scheduler/engine-notifications';
import { IdentityError, type OrgDoc } from '@scheduler/engine-identity';
import type { HandlerDeps } from './audit-trail';

type QueueTx = Parameters<typeof enqueue>[0];

const UNIT = /^orgs\/([A-Za-z0-9_-]{1,64})\/units\/([A-Za-z0-9_-]{1,64})$/;

/** The org and unit of a full unit path; anything else is refused before it is used. */
export function parseUnitPath(path: string): { orgId: string; unitId: string } {
  const m = UNIT.exec(path);
  if (m === null) throw new IdentityError('INVALID_INPUT', 'The request is not valid.');
  return { orgId: m[1] as string, unitId: m[2] as string };
}

/** The write port Notifications needs, over an Identity transaction (nothing here deletes). */
export function queueTx(deps: HandlerDeps): QueueTx {
  return {
    get: (path) => deps.tx.get(path),
    set: (path, data) => deps.tx.set(path, data),
    delete: () => {
      throw new Error('NOT_SUPPORTED: delete in an access transaction');
    },
  };
}

/** A safe event ID of fixed length from the parts that make the message one-off (R-NOT-015). */
export function eventKey(...parts: readonly (string | number)[]): string {
  return createHash('sha256').update(parts.join('|')).digest('base64url').slice(0, 40);
}

export type AccessNotice =
  | 'access_welcome'
  | 'access_ending'
  | 'access_extended'
  | 'access_reopened'
  | 'access_endedEarly'
  | 'access_ending_admin';

/**
 * Queues one access notice in the caller's transaction; a repeat with the same key does nothing.
 * A trial org queues none (Legal L17-14): its testers get the one combined trial-end notice, since
 * the access texts are untrue there (no extensions, and every record is deleted within 7 days).
 */
// @rule R-PRV-034
export async function queueNotice(
  deps: HandlerDeps,
  orgId: string,
  notice: {
    readonly kind: AccessNotice;
    readonly key: string;
    readonly recipientId: string;
    readonly unitId: string;
    readonly count?: number | 'pending';
  },
): Promise<void> {
  const org = await deps.tx.get<OrgDoc>(`orgs/${orgId}`);
  if (org?.kind === 'trial') return;
  const data: Record<string, string | number> = { unitId: notice.unitId };
  if (notice.count !== undefined) data['count'] = notice.count;
  await enqueue(
    queueTx(deps),
    orgId,
    {
      eventId: notice.key,
      kind: notice.kind,
      recipientId: notice.recipientId,
      unitId: notice.unitId,
      data,
    },
    deps,
  );
}
