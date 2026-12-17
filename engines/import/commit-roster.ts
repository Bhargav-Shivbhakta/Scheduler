import type { BusyBlock } from '../rules';
import { createBookingRecord } from '../booking';
import { weekly } from './booking-record';
import { NONE, offeringIdOf } from './commit-course';
import type { StepEnv, StepTally } from './commit-course';
import { loadChunk } from './job';
import { ENROLLMENT_CATEGORY, MAX_BUSY_BLOCKS, MAX_ENROLLMENTS } from './limits';
import {
  busyOf,
  busyPath,
  emailIndexPath,
  emailKey,
  enrollmentPath,
  enrollmentsOf,
  personPath,
  duePath,
  hashId,
  offeringPath,
  removalPath,
  sourcePath,
} from './paths';
import { audit, identityTrail } from './trail';
import { gradingDefault } from './commit-grading';
import { deletionBlocked } from './holds';
import type { Meeting, RosterPerson, RosterSection, Staged } from './types';

const live = (rows: readonly Staged[]): RosterPerson[] =>
  (rows as RosterPerson[]).filter((p) => !p.skipped);

/** Worker roles for the roster's people, through Identity only (R-ACC-006). */
export async function peopleStep(env: StepEnv, index: number): Promise<StepTally> {
  const { s, job, importId } = env;
  const people = live(await loadChunk(s, job, importId, index));
  if (people.length === 0) return NONE;
  const rows = people.map((p) => ({ email: p.emailLower, displayName: p.displayName }));
  const written = await env.deps.identity.upsertRoster(env.ctx, env.unitPath, rows, s.identity);
  await identityTrail(s, job.orgId, written);
  const added = written.events
    .filter((e) => e.type === 'person.added')
    .map((e) => String(e.payload['personId']));
  const addedSet = new Set(added);
  const roleChanged = written.events
    .filter((e) => e.type === 'membership.changed')
    .map((e) => String(e.payload['personId']))
    .filter((id) => !addedSet.has(id));
  const log = (tag: string, ids: string[], after: Record<string, unknown>) =>
    ids.length === 0
      ? Promise.resolve()
      : audit(s, job.orgId, {
          actorId: env.ctx.pid,
          action: `import.${tag}`,
          target: env.unitPath,
          after,
          subjectIds: ids,
          id: `${importId}-${env.step}-${tag}`,
        });
  await log('peopleAdded', added, { role: 'worker', added: added.length });
  await log('rolesChanged', roleChanged, { role: 'worker', changed: roleChanged.length });
  return { ...NONE, ...written.value };
}

interface Plan {
  readonly offeringIds: string[];
  readonly blocks: Map<string, Meeting>;
  readonly busyOnly: number;
}

/** Sections in a platform offering become enrollments; every section becomes busy time. */
async function planPerson(env: StepEnv, p: RosterPerson): Promise<Plan> {
  const { s, job } = env;
  const offeringIds: string[] = [];
  const blocks = new Map<string, Meeting>();
  let busyOnly = 0;
  for (const sec of p.sections) {
    const id = offeringIdOf(job.termId, `c|${sec.classNbr}`);
    const found = await s.tx.get<{ pattern?: Meeting[] }>(offeringPath(job.orgId, job.unitId, id));
    const meetings = found?.pattern ?? sec.meetings;
    if (found === undefined) busyOnly++;
    else offeringIds.push(id);
    for (const m of meetings) blocks.set(`${m.isoWeekday}|${m.startMinute}|${m.endMinute}`, m);
  }
  return { offeringIds, blocks, busyOnly };
}

interface BusyDoc {
  readonly source: string;
  readonly termId?: string;
  readonly pattern: BusyBlock;
}

/** Replaces this term's roster busy blocks; own (self) blocks stay (R-IMP-016, R-IMP-018). */
async function writeBusy(
  env: StepEnv,
  pid: string,
  blocks: Map<string, Meeting>,
): Promise<BusyBlock[]> {
  const { s, job } = env;
  const at = s.now().toISOString();
  const existing = await s.tx.list<BusyDoc>(busyOf(job.orgId, pid), MAX_BUSY_BLOCKS);
  const keep = existing.filter((b) => b.data.source !== 'roster' || b.data.termId !== job.termId);
  const next = new Map<string, BusyBlock>();
  for (const [k, m] of blocks) next.set(hashId('b', `${job.termId}|${k}`), weekly(m));
  for (const b of existing)
    if (!keep.includes(b) && !next.has(b.id)) s.tx.delete(busyPath(job.orgId, pid, b.id));
  for (const [id, pattern] of next)
    s.tx.set(busyPath(job.orgId, pid, id), {
      orgId: job.orgId,
      source: 'roster',
      termId: job.termId,
      pattern,
      updatedAt: at,
      updatedBy: 'system',
    });
  return [...keep.map((b) => b.data.pattern), ...next.values()];
}

/**
 * A re-import replaces this unit and term's enrollments: the ones no longer on the roster are
 * deleted (T-54 (9)), unless a legal hold defers deletion.
 */
async function dropStale(env: StepEnv, pid: string, keep: readonly string[]): Promise<void> {
  const { s, job } = env;
  const mine = await s.tx.listWhere<{ unitId?: string }>(
    enrollmentsOf(job.orgId, pid),
    'termId',
    job.termId,
    MAX_ENROLLMENTS,
  );
  for (const e of mine)
    if (e.data.unitId === job.unitId && !keep.includes(e.id))
      s.tx.delete(enrollmentPath(job.orgId, pid, e.id));
}

async function records(
  env: StepEnv,
  pid: string,
  p: RosterPerson,
  holdDeletes: boolean,
): Promise<number> {
  const { s, job } = env;
  const plan = await planPerson(env, p);
  const at = s.now().toISOString();
  if (!holdDeletes) await dropStale(env, pid, plan.offeringIds);
  for (const id of plan.offeringIds)
    s.tx.set(enrollmentPath(job.orgId, pid, id), {
      orgId: job.orgId,
      unitId: job.unitId,
      termId: job.termId,
      offeringId: id,
      category: ENROLLMENT_CATEGORY,
      updatedAt: at,
      updatedBy: 'system',
    });
  const busy = await writeBusy(env, pid, plan.blocks);
  await createBookingRecord(
    s.tx,
    personPath(job.orgId, pid),
    job.termId,
    { busyIntervals: busy, enrolledOfferingIds: plan.offeringIds },
    s.now,
  );
  return plan.busyOnly;
}

/** Roster records per person, in one transaction for the whole step (R-IMP-013, R-IMP-015). */
// @rule R-IMP-013
export async function recordsStep(env: StepEnv, index: number): Promise<StepTally> {
  const { s, job, importId } = env;
  let busyOnly = 0;
  let skipped = 0;
  const holdDeletes = await deletionBlocked(env.deps, job);
  for (const p of live(await loadChunk(s, job, importId, index))) {
    const found = await s.tx.get<{ pid: string }>(emailIndexPath(job.orgId, p.emailLower));
    if (found === undefined) {
      skipped++;
      continue;
    }
    await gradingDefault(env, found.pid);
    busyOnly += await records(env, found.pid, p, holdDeletes);
    s.tx.set(sourcePath(job.orgId, job.unitId, job.termId, emailKey(p.emailLower)), {
      orgId: job.orgId,
      unitId: job.unitId,
      termId: job.termId,
      emailLower: p.emailLower,
    });
    const key = emailKey(p.emailLower);
    if ((await s.tx.get(duePath(job.orgId, job.unitId, job.termId, key))) !== undefined)
      s.tx.delete(duePath(job.orgId, job.unitId, job.termId, key));
    const removed = await s.tx.get(removalPath(job.orgId, job.unitId, job.termId, found.pid));
    if (removed !== undefined)
      s.tx.delete(removalPath(job.orgId, job.unitId, job.termId, found.pid));
  }
  return { ...NONE, skipped, unmatched: busyOnly };
}

export type { RosterSection };
