import { expect, it } from 'vitest';
import { sweepImports } from './cleanup';
import type { JobQuery, JobRef } from './cleanup';
import {
  acceptAll,
  crashAfter,
  lecture,
  startSchedule,
  worldWithDirectory,
} from './flow.helpers.fakes';
import { commitImport } from './commit';
import type { ImportDeps } from './ports';
import { ORG, UNIT, UNIT_PATH } from './testing.fakes';
import type { World } from './testing.fakes';
import type { JobDoc } from './types';

const jobKey = (id: string) => `${UNIT_PATH}/imports/${id}`;
const ref = (importId: string): JobRef => ({ orgId: ORG, unitId: UNIT, importId });
const stuckQuery = (id: string): JobQuery => ({
  expired: () => Promise.resolve([]),
  filesLeft: () => Promise.resolve([]),
  stuck: () => Promise.resolve([ref(id)]),
});
const opts = {
  nowIso: '2027-03-01T00:00:00.000Z',
  limit: 50,
  stuckAfterIso: '2027-02-01T00:00:00.000Z',
};
const job = (w: World, id: string) => w.db.at<JobDoc>(jobKey(id)) as JobDoc;
const events = (w: World) =>
  w.db.under(`orgs/${ORG}/domainEvents/`).map((p) => w.db.at(p) as { type: string });

async function stuckJob(w: World): Promise<string> {
  const r = await startSchedule(w, [lecture('1'), lecture('2')]);
  await acceptAll(w, r.importId);
  const flaky = crashAfter(w, 2);
  await expect(
    commitImport(flaky.admin, { unitPath: UNIT_PATH, importId: r.importId }, flaky.deps),
  ).rejects.toThrow('CRASH');
  expect(job(w, r.importId).status).toBe('committing');
  return r.importId;
}

it('[R-IMP-018] the sweep resumes a stuck commit as the system and finishes it', async () => {
  const w = worldWithDirectory();
  const id = await stuckJob(w);
  const res = await sweepImports(w.deps, stuckQuery(id), opts);
  expect(res).toMatchObject({ resumed: 1, failed: 0 });
  expect(job(w, id)).toMatchObject({ status: 'committed', fileRef: null, expiresAt: null });
  const entry = w.db
    .under(`orgs/${ORG}/audit/`)
    .map((p) => w.db.at(p) as { action: string; actorId: string })
    .find((a) => a.action === 'import.committed');
  expect(entry?.actorId).toBe('system');
  expect(w.files.files.size).toBe(0);
});
it('[R-IMP-018] a stuck commit that keeps failing is marked failed after 3 resumes, its data deleted and ops told', async () => {
  const w = worldWithDirectory();
  const id = await stuckJob(w);
  w.db.seed(jobKey(id), { ...job(w, id), chunks: 2 });
  for (let i = 1; i <= 3; i++) {
    expect(await sweepImports(w.deps, stuckQuery(id), opts)).toMatchObject({ failed: 0 });
    expect(job(w, id)).toMatchObject({ status: 'committing', resumes: i });
  }
  expect(await sweepImports(w.deps, stuckQuery(id), opts)).toMatchObject({ resumed: 0, failed: 1 });
  expect(job(w, id)).toMatchObject({ status: 'failed', fileRef: null, expiresAt: null });
  expect(w.files.files.size).toBe(0);
  expect(w.db.at(`orgs/${ORG}/destructionRecords/${id}-file`)).toMatchObject({ reason: 'failed' });
  expect(events(w).some((e) => e.type === 'import.commitFailed')).toBe(true);
  const actions = w.db
    .under(`orgs/${ORG}/audit/`)
    .map((p) => (w.db.at(p) as { action: string }).action);
  expect(actions).toContain('import.failed');
  expect(w.db.under(`${jobKey(id)}/rows/`)).toEqual([]);
  expect(JSON.stringify(job(w, id))).not.toContain('@campus.test');
});
it('[R-IMP-019] a failed commit keeps its file while a legal hold applies, and the sweep deletes it later', async () => {
  const w = worldWithDirectory();
  const id = await stuckJob(w);
  w.db.seed(jobKey(id), { ...job(w, id), chunks: 2 });
  const held: ImportDeps = { ...w.deps, holds: () => Promise.resolve([{ category: 'imports' }]) };
  for (let i = 0; i < 4; i++) await sweepImports(held, stuckQuery(id), opts);
  expect(job(w, id).status).toBe('failed');
  expect(job(w, id).fileRef).not.toBeNull();
  const left: JobQuery = {
    ...stuckQuery(id),
    stuck: () => Promise.resolve([]),
    filesLeft: () => Promise.resolve([ref(id)]),
  };
  expect(await sweepImports(w.deps, left, opts)).toMatchObject({ filesDeleted: 1 });
  expect(job(w, id).fileRef).toBeNull();
});
it('[R-IMP-019] a commit that finishes under a legal hold keeps its file; unreadable holds do the same', async () => {
  for (const holds of [
    () => Promise.resolve([{ category: 'imports', subjectId: 'p1' }]),
    () => Promise.reject(new Error('STORE_DOWN')),
  ]) {
    const w = worldWithDirectory();
    const r = await startSchedule(w, [lecture('1')]);
    await acceptAll(w, r.importId);
    const deps: ImportDeps = { ...w.deps, holds };
    const out = await commitImport(w.admin, { unitPath: UNIT_PATH, importId: r.importId }, deps);
    expect(out.status).toBe('committed');
    expect(job(w, r.importId).fileRef).not.toBeNull();
    expect(w.files.files.size).toBe(1);
    expect(w.db.under(`${jobKey(r.importId)}/rows/`).length).toBeGreaterThan(0);
  }
});
it('[R-IMP-019] a job that is not stuck any more is left alone', async () => {
  const w = worldWithDirectory();
  const r = await startSchedule(w);
  const res = await sweepImports(w.deps, stuckQuery(r.importId), opts);
  expect(res).toMatchObject({ resumed: 0, failed: 0 });
  expect(job(w, r.importId).status).toBe('review');
});
it('[R-IMP-019] a stuck job that no longer exists is skipped without stopping the sweep', async () => {
  const w = worldWithDirectory();
  expect(await sweepImports(w.deps, stuckQuery('gone'), opts)).toMatchObject({
    resumed: 0,
    failed: 0,
  });
});
