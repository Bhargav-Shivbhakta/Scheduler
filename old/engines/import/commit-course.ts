import type { Ctx } from '../identity';
import { loadChunk } from './job';
import { emailIndexPath, hashId, locationPath, offeringPath } from './paths';
import type { ImportDeps, ImportScope } from './ports';
import { audit, identityTrail } from './trail';
import type { CourseRow, JobDoc, Staged } from './types';

export interface StepEnv {
  readonly ctx: Ctx;
  readonly s: ImportScope;
  readonly job: JobDoc;
  readonly importId: string;
  readonly unitPath: string;
  readonly deps: ImportDeps;
  readonly step: string;
}

export interface StepTally {
  readonly added: number;
  readonly changed: number;
  readonly unchanged: number;
  readonly unmatched: number;
  readonly skipped: number;
  readonly removed: number;
}
export const NONE: StepTally = {
  added: 0,
  changed: 0,
  unchanged: 0,
  unmatched: 0,
  skipped: 0,
  removed: 0,
};

export const offeringIdOf = (termId: string, key: string): string =>
  hashId('o', `${termId}|${key}`);

const live = (rows: readonly Staged[]): CourseRow[] =>
  (rows as CourseRow[]).filter((r) => !r.skipped);

/** Host roles from the instructor field, through Identity only (R-ACC-005). */
export async function hostsStep(env: StepEnv, index: number): Promise<StepTally> {
  const { s, job, importId } = env;
  const rows = live(await loadChunk(s, job, importId, index)).filter(
    (r) => r.instructorEmail !== null,
  );
  if (rows.length === 0) return NONE;
  const people = rows.map((r) => {
    const email = r.instructorEmail as string;
    return { email, displayName: r.instructorName ?? email.split('@')[0] };
  });
  const written = await env.deps.identity.deriveHosts(env.ctx, env.unitPath, people, s.identity);
  await identityTrail(s, job.orgId, written);
  const ids = written.events
    .filter((e) => e.type === 'person.added')
    .map((e) => String(e.payload['personId']));
  if (ids.length > 0)
    await audit(s, job.orgId, {
      actorId: env.ctx.pid,
      action: 'import.peopleAdded',
      target: env.unitPath,
      after: { role: 'host', added: ids.length },
      subjectIds: ids,
      id: `${importId}-${env.step}`,
    });
  return {
    ...NONE,
    added: written.value.added,
    changed: written.value.changed,
    unchanged: written.value.unchanged,
  };
}

function offeringDoc(
  job: JobDoc,
  row: CourseRow,
  hostIds: readonly string[],
  existing: Record<string, unknown> | undefined,
  at: string,
) {
  const roomText = row.room;
  const noEvents = row.noEvents || existing?.['noEvents'] === true;
  return {
    ...existing,
    orgId: job.orgId,
    unitId: job.unitId,
    termId: job.termId,
    subject: row.subject,
    catalog: row.catalog,
    section: row.section,
    classNbr: row.classNbr,
    component: row.component,
    hostIds,
    pattern: row.meetings.map((m) => ({ ...m })),
    noFixedTime: row.noFixedTime,
    locationId: roomText === null ? null : hashId('l', roomText.toLowerCase()),
    enrollment: row.enrollment,
    mode: row.online ? 'online' : 'in_person',
    noEvents,
    /** No host yet (an accepted unmatched instructor): no event can be made until one is set. */
    hostsPending: hostIds.length === 0 && !noEvents,
    updatedAt: at,
    updatedBy: 'system',
  };
}

const same = (a: Record<string, unknown> | undefined, b: Record<string, unknown>): boolean =>
  a !== undefined &&
  JSON.stringify({ ...a, updatedAt: 0 }) === JSON.stringify({ ...b, updatedAt: 0 });

async function hostIdsOf(
  s: ImportScope,
  orgId: string,
  row: CourseRow,
  existing: unknown,
): Promise<string[]> {
  if (row.instructorEmail === null)
    return (existing as { hostIds?: string[] } | undefined)?.hostIds ?? [];
  const index = await s.tx.get<{ pid: string }>(emailIndexPath(orgId, row.instructorEmail));
  return index === undefined ? [] : [index.pid];
}

/** Offerings and their rooms, matched on the natural key, so a re-import changes in place (R-IMP-018). */
// @rule R-IMP-018
// @rule R-IMP-007
// @rule R-IMP-024
export async function offeringsStep(env: StepEnv, index: number): Promise<StepTally> {
  const { s, job, importId } = env;
  const at = s.now().toISOString();
  const tally = { added: 0, changed: 0, unchanged: 0 };
  const rooms = new Map<string, string>();
  for (const row of live(await loadChunk(s, job, importId, index))) {
    const path = offeringPath(job.orgId, job.unitId, offeringIdOf(job.termId, row.key));
    const existing = await s.tx.get<Record<string, unknown>>(path);
    const doc = offeringDoc(job, row, await hostIdsOf(s, job.orgId, row, existing), existing, at);
    if (existing === undefined) tally.added++;
    else if (same(existing, doc)) tally.unchanged++;
    else tally.changed++;
    if (!same(existing, doc)) s.tx.set(path, doc);
    if (row.room !== null) rooms.set(hashId('l', row.room.toLowerCase()), row.room);
  }
  for (const [id, room] of rooms)
    s.tx.set(locationPath(job.orgId, id), {
      orgId: job.orgId,
      code: room,
      name: room,
      updatedAt: at,
      updatedBy: 'system',
    });
  await audit(s, job.orgId, {
    actorId: env.ctx.pid,
    action: 'import.offerings',
    target: env.unitPath,
    after: tally,
    id: `${importId}-${env.step}`,
  });
  return { ...NONE, ...tally };
}

/** Enrollment file: head counts only, onto offerings that already exist (R-IMP-012). */
export async function countsStep(env: StepEnv, index: number): Promise<StepTally> {
  const { s, job, importId } = env;
  const at = s.now().toISOString();
  const tally = { added: 0, changed: 0, unchanged: 0, unmatched: 0 };
  for (const row of live(await loadChunk(s, job, importId, index))) {
    const path = offeringPath(job.orgId, job.unitId, offeringIdOf(job.termId, row.key));
    const existing = await s.tx.get<Record<string, unknown>>(path);
    if (existing === undefined || row.enrollment === null) tally.unmatched++;
    else if (existing['enrollment'] === row.enrollment) tally.unchanged++;
    else {
      tally.changed++;
      s.tx.set(path, {
        ...existing,
        enrollment: row.enrollment,
        updatedAt: at,
        updatedBy: 'system',
      });
    }
  }
  await audit(s, job.orgId, {
    actorId: env.ctx.pid,
    action: 'import.counts',
    target: env.unitPath,
    after: tally,
    id: `${importId}-${env.step}`,
  });
  return { ...NONE, ...tally };
}
