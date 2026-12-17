import { must } from './fixtures.fakes';
import { expect, it } from 'vitest';
import { sweepImports } from './cleanup';
import type { JobQuery, JobRef } from './cleanup';
import { destroyFile } from './destroy';
import { describeEngine } from './index';
import { acceptAll, lecture, startSchedule, worldWithDirectory } from './flow.helpers.fakes';
import { commitImport } from './commit';
import { ORG, UNIT, UNIT_PATH } from './testing.fakes';
import type { World } from './testing.fakes';
import type { JobDoc } from './types';

const jobKey = (id: string) => `${UNIT_PATH}/imports/${id}`;
const ref = (importId: string): JobRef => ({ orgId: ORG, unitId: UNIT, importId });
const query = (o: Partial<Record<'expired' | 'filesLeft' | 'stuck', JobRef[]>>): JobQuery => ({
  expired: () => Promise.resolve(o.expired ?? []),
  filesLeft: () => Promise.resolve(o.filesLeft ?? []),
  stuck: () => Promise.resolve(o.stuck ?? []),
});
const opts = (holds: readonly { category?: string; subjectId?: string }[] = []) => ({
  nowIso: '2027-03-01T00:00:00.000Z',
  holds: () => Promise.resolve(holds),
  limit: 50,
  stuckAfterIso: '2027-02-01T00:00:00.000Z',
});

it('deletes an abandoned import, its staged rows and its raw file, with a destruction record', async () => {
  const w = worldWithDirectory();
  const r = await startSchedule(w);
  const res = await sweepImports(w.deps, query({ expired: [ref(r.importId)] }), opts());
  expect(res).toEqual({ abandoned: 1, held: 0, unreadable: 0, filesDeleted: 0, stuck: 0 });
  expect(w.files.files.size).toBe(0);
  expect(w.db.under(`${jobKey(r.importId)}/rows`)).toEqual([]);
  expect((w.db.at<JobDoc>(jobKey(r.importId)) as JobDoc).status).toBe('abandoned');
  expect(w.db.at(`orgs/${ORG}/destructionRecords/${r.importId}-file`)).toMatchObject({
    reason: 'abandoned',
  });
});
it('a legal hold on imports defers the deletion', async () => {
  const w = worldWithDirectory();
  const r = await startSchedule(w);
  const res = await sweepImports(
    w.deps,
    query({ expired: [ref(r.importId)] }),
    opts([{ category: 'imports' }]),
  );
  expect(res).toMatchObject({ abandoned: 0, held: 1 });
  expect(w.files.files.size).toBe(1);
  const other = await sweepImports(
    w.deps,
    query({ expired: [ref(r.importId)] }),
    opts([{ category: 'hours' }, { category: 'imports', subjectId: 'p1' }]),
  );
  expect(other.abandoned).toBe(1);
});
it('never abandons a committed, committing, refused or abandoned job', async () => {
  const w = worldWithDirectory();
  const r = await startSchedule(w);
  for (const status of ['committed', 'committing', 'refused', 'abandoned'] as const) {
    w.db.seed(jobKey(r.importId), { ...(w.db.at<JobDoc>(jobKey(r.importId)) as JobDoc), status });
    expect(
      (await sweepImports(w.deps, query({ expired: [ref(r.importId)] }), opts())).abandoned,
    ).toBe(0);
  }
});
it('finishes a file deletion that a crash left behind, and only for finished jobs', async () => {
  const w = worldWithDirectory();
  const r = await startSchedule(w, [lecture('1')]);
  await acceptAll(w, r.importId);
  const files = new Map(w.files.files);
  await commitImport(w.admin, { unitPath: UNIT_PATH, importId: r.importId }, w.deps);
  const [name, bytes] = must([...files][0]);
  w.files.files.set(name, bytes);
  w.db.seed(jobKey(r.importId), {
    ...(w.db.at<JobDoc>(jobKey(r.importId)) as JobDoc),
    fileRef: name,
  });
  const live = await startSchedule(w, [lecture('2')]);
  const res = await sweepImports(
    w.deps,
    query({ filesLeft: [ref(r.importId), ref(live.importId)], stuck: [ref('x')] }),
    opts(),
  );
  expect(res).toMatchObject({ filesDeleted: 1, stuck: 1 });
  expect(w.files.files.has(name)).toBe(false);
  expect(w.files.files.size).toBe(1);
});

it('keeps the job pointing at the file when storage fails, so the sweep retries', async () => {
  const w: World = worldWithDirectory();
  const r = await startSchedule(w);
  w.files.failRemove = true;
  await expect(destroyFile(w.deps, ORG, UNIT, r.importId, 'abandoned')).rejects.toThrow(
    'STORAGE_DOWN',
  );
  expect((w.db.at<JobDoc>(jobKey(r.importId)) as JobDoc).fileRef).not.toBeNull();
  w.files.failRemove = false;
  await destroyFile(w.deps, ORG, UNIT, r.importId, 'abandoned');
  await destroyFile(w.deps, ORG, UNIT, r.importId, 'abandoned');
  expect(w.files.removed).toHaveLength(1);
});
it('does nothing for a job that is gone', async () => {
  const w = worldWithDirectory();
  await destroyFile(w.deps, ORG, UNIT, 'missing', 'abandoned');
  expect(w.files.removed).toEqual([]);
});

it('describes itself', () => {
  expect(describeEngine().name).toBe('import');
});

it('skips an organization whose legal holds cannot be read, and reads each organization once', async () => {
  const w = worldWithDirectory();
  const r = await startSchedule(w);
  let reads = 0;
  const failing = {
    ...opts(),
    holds: () => {
      reads++;
      return Promise.reject(new Error('STORE_DOWN'));
    },
  };
  const res = await sweepImports(
    w.deps,
    query({ expired: [ref(r.importId)], filesLeft: [ref(r.importId)] }),
    failing,
  );
  expect(res).toMatchObject({ abandoned: 0, filesDeleted: 0, unreadable: 2 });
  expect(reads).toBe(1);
  expect(w.files.files.size).toBe(1);
});
it('a hold on every category, or on imports, also defers deleting a left-over file', async () => {
  const w = worldWithDirectory();
  const r = await startSchedule(w, [lecture('7')]);
  await acceptAll(w, r.importId);
  w.db.seed(jobKey(r.importId), {
    ...(w.db.at<JobDoc>(jobKey(r.importId)) as JobDoc),
    status: 'committed',
  });
  const res = await sweepImports(w.deps, query({ filesLeft: [ref(r.importId)] }), opts([{}]));
  expect(res).toMatchObject({ filesDeleted: 0, held: 1 });
  expect(w.files.files.size).toBe(1);
});
