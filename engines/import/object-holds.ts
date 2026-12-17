import { discardUploads } from './uploads';
import { deletionBlocked, held } from './holds';
import { hashId, jobsOf } from './paths';
import type { ImportDeps, ImportHold } from './ports';
import { audit } from './trail';

const REF = /^orgs\/([^/]+)\/imports\/([^/]+)\/[^/]+$/;
const PAGE = 200;
const MAX_PAGES = 500;
const DAY_MS = 86_400_000;
/** The bucket's lifecycle rule deletes at 7 days; unheld objects are deleted here first, with a record. */
export const SELF_DELETE_DAYS = 6;

export interface HoldSyncResult {
  readonly held: number;
  readonly released: number;
  readonly deleted: number;
}

/** Writes the audit entry for one hold change; the object name is hashed, never shown. */
async function trail(
  deps: ImportDeps,
  at: { orgId: string; unitId: string },
  ref: string,
  action: 'import.objectHeld' | 'import.objectReleased',
): Promise<void> {
  await deps.runtime.transact((s) =>
    audit(s, at.orgId, {
      actorId: 'system',
      action,
      target: `orgs/${at.orgId}/units/${at.unitId}`,
      after: { status: action === 'import.objectHeld' ? 'held' : 'released' },
      id: `${hashId('u', ref)}-${action === 'import.objectHeld' ? 'h' : 'r'}-${s.now().getTime()}`.slice(
        0,
        64,
      ),
    }),
  );
}

/**
 * True while a job still points to the file (for example one waiting in `review`): that job's
 * own commit, abandonment or sweep deletes the file and writes the one record, so the hourly
 * job leaves it alone (T-64).
 */
async function jobUses(
  deps: ImportDeps,
  at: { orgId: string; unitId: string },
  ref: string,
): Promise<boolean> {
  const found = await deps.runtime.transact((s) =>
    s.tx.listWhere(jobsOf(at.orgId, at.unitId), 'fileRef', ref, 1),
  );
  return found.length > 0;
}

/**
 * Before the engine deletes an object it has decided no hold covers: clears a temporary hold
 * that is still on it (the hourly job may not have released it yet), and audits the release.
 * `force` is for refused and failed uploads, which are deleted even under a hold (Legal Q1).
 */
// @rule R-IMP-020
export async function releaseForDeletion(
  deps: ImportDeps,
  at: { orgId: string; unitId: string },
  ref: string,
): Promise<void> {
  const meta = await deps.files.stat(ref).catch(() => undefined);
  if (meta?.temporaryHold !== true) return;
  await deps.files.setHold(ref, false);
  await trail(deps, at, ref, 'import.objectReleased').catch(() => undefined);
}

/** Sets the temporary hold on a file the moment the engine first sees it, if a hold covers its unit. */
// @rule R-IMP-020
export async function holdIfCovered(
  deps: ImportDeps,
  at: { orgId: string; unitId: string },
  ref: string,
): Promise<void> {
  if (!(await deletionBlocked(deps, at))) return;
  await deps.files.setHold(ref, true);
  await trail(deps, at, ref, 'import.objectHeld');
}

type UnitHolds = Map<string, Promise<readonly ImportHold[] | null>>;

function shouldHold(deps: ImportDeps, cache: UnitHolds, o: string, u: string): Promise<boolean> {
  const key = `${o}/${u}`;
  if (!cache.has(key))
    cache.set(
      key,
      deps.holds(o, u).catch(() => null),
    );
  return (cache.get(key) as Promise<readonly ImportHold[] | null>).then(
    (holds) => holds === null || held(holds),
  );
}

/**
 * The hourly job (T-61 (1)). Every import object covered by an active legal hold gets a GCS
 * temporary hold, so the bucket's lifecycle rule cannot delete it; when the hold ends the
 * temporary hold is released (audited). An unheld object that is about to reach the lifecycle
 * age is deleted here instead, with a destruction record, so no object disappears unrecorded.
 * Holds that cannot be read count as holds (fail closed).
 */
// @rule R-IMP-020
export async function syncObjectHolds(deps: ImportDeps, nowIso: string): Promise<HoldSyncResult> {
  const out = { held: 0, released: 0, deleted: 0 };
  const cache: UnitHolds = new Map();
  let token: string | null = null;
  for (let page = 0; page < MAX_PAGES; page++) {
    const got = await deps.files.list(token, PAGE);
    for (const o of got.objects) {
      const m = REF.exec(o.ref);
      if (m === null) continue;
      const at = { orgId: m[1] as string, unitId: m[2] as string };
      const hold = await shouldHold(deps, cache, at.orgId, at.unitId);
      if (hold && !o.temporaryHold) {
        await deps.files.setHold(o.ref, true);
        await trail(deps, at, o.ref, 'import.objectHeld');
        out.held++;
      } else if (!hold && o.temporaryHold) {
        await deps.files.setHold(o.ref, false);
        await trail(deps, at, o.ref, 'import.objectReleased');
        out.released++;
      }
      const old = Date.parse(nowIso) - Date.parse(o.createdAt) >= SELF_DELETE_DAYS * DAY_MS;
      if (!hold && old && !(await jobUses(deps, at, o.ref))) {
        await discardUploads(deps, at, [o.ref], 'lifecycle');
        out.deleted++;
      }
    }
    token = got.next;
    if (token === null) return out;
  }
  throw new Error('TOO_MANY_OBJECTS');
}
