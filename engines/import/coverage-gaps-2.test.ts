import { expect, it } from 'vitest';
import { sweepImports } from './cleanup';
import type { JobQuery } from './cleanup';
import { commitImport } from './commit';
import { applyFix } from './fix';
import { csvOf, put, SCHEDULE_HEADER } from './fixtures.fakes';
import {
  acceptAll,
  hostsFile,
  lecture,
  person,
  start,
  startRoster,
  startSchedule,
  worldWithDirectory,
} from './flow.helpers.fakes';
import type { World } from './testing.fakes';
import { listIssues } from './issues';
import { personPath, emailIndexPath } from './paths';
import { previewRemovals } from './preview';
import { ORG, UNIT, UNIT_PATH } from './testing.fakes';
import type { JobDoc } from './types';

const NOSEC = SCHEDULE_HEADER.filter((h) => h !== 'Section' && h !== 'Class Nbr');
const NOSEC_ROW = ['CS', '160', 'LEC', '0012345', 'MW', '09:30 AM', '10:45 AM', 'GMCS 333', '40'];
const assign = (w: World, importId: string, issueId: string, fix: Record<string, unknown>) =>
  applyFix(w.admin, { unitPath: UNIT_PATH, importId, issueId, fix }, w.deps);
const code = async (p: Promise<unknown>): Promise<string> => {
  try {
    await p;
  } catch (e) {
    return (e as { code?: string }).code ?? 'ERR';
  }
  return 'none';
};

it('[R-IMP-001] a faculty file sent with a column fix must itself be clean, and a file that changed is refused', async () => {
  const w = worldWithDirectory();
  const r = await start(w, 'schedule', [
    [...NOSEC, 'Part'],
    [...NOSEC_ROW, '07'],
  ]);
  const issue = (await listIssues(w.admin, UNIT_PATH, r.importId, w.deps)).issues.find(
    (i) => i.code === 'MISSING_SECTION',
  );
  const fixed = { type: 'map_column', column: 'J', field: 'section' };
  const bad = put(
    w.files,
    csvOf([
      ['Faculty ID', 'University Email', 'Student ID'],
      ['1', 'a@campus.test', '2'],
    ]),
    'hb',
  );
  const id = (await listIssues(w.admin, UNIT_PATH, r.importId, w.deps)).issues[0]?.id as string;
  expect(await code(assign(w, r.importId, id, { ...fixed, hostsFileRef: bad }))).toBe(
    'INVALID_INPUT',
  );
  const job = w.db.at<JobDoc>(`${UNIT_PATH}/imports/${r.importId}`) as JobDoc;
  w.files.files.set(
    job.fileRef as string,
    csvOf([
      ['Name', 'RedID'],
      ['a', '1'],
    ]),
  );
  expect(issue).toBeDefined();
  expect(
    await code(
      assign(w, r.importId, issue?.id as string, { ...fixed, hostsFileRef: hostsFile(w) }),
    ),
  ).toBe('INVALID_INPUT');
});

it('[R-IMP-013] the removal preview skips a person whose records are gone', async () => {
  const w = worldWithDirectory();
  w.db.now = new Date('2027-02-01T12:00:00.000Z');
  const rows = [...person('A', 'a@campus.test'), ...person('B', 'b@campus.test')];
  const first = await startRoster(w, rows);
  await acceptAll(w, first.importId);
  await commitImport(w.admin, { unitPath: UNIT_PATH, importId: first.importId }, w.deps);
  const again = await startRoster(w, person('A', 'a@campus.test'));
  const pid = (w.db.at<{ pid: string }>(emailIndexPath(ORG, 'b@campus.test')) as { pid: string })
    .pid;
  w.db.remove(personPath(ORG, pid));
  expect((await previewRemovals(w.admin, UNIT_PATH, again.importId, w.deps)).people).toEqual([]);
  w.db.remove(emailIndexPath(ORG, 'b@campus.test'));
  expect((await previewRemovals(w.admin, UNIT_PATH, again.importId, w.deps)).people).toEqual([]);
});

it('[R-IMP-019] a commit that finished while the sweep was resuming it is not counted as a failure', async () => {
  const w = worldWithDirectory();
  const r = await startSchedule(w, [lecture('1')]);
  await acceptAll(w, r.importId);
  const key = `${UNIT_PATH}/imports/${r.importId}`;
  w.db.seed(key, { ...(w.db.at<JobDoc>(key) as JobDoc), status: 'committing' });
  let calls = 0;
  const inner = w.deps.runtime;
  const deps = {
    ...w.deps,
    runtime: {
      transact: async <T>(fn: Parameters<typeof inner.transact<T>>[0]): Promise<T> => {
        const out = await inner.transact(fn);
        if (++calls === 1)
          w.db.seed(key, { ...(w.db.at<JobDoc>(key) as JobDoc), status: 'failed' });
        return out;
      },
    },
  };
  const query: JobQuery = {
    expired: () => Promise.resolve([]),
    filesLeft: () => Promise.resolve([]),
    stuck: () => Promise.resolve([{ orgId: ORG, unitId: UNIT, importId: r.importId }]),
  };
  const res = await sweepImports(deps, query, { nowIso: 'x', limit: 5, stuckAfterIso: 'x' });
  expect(res).toMatchObject({ resumed: 0, failed: 0 });
  expect((w.db.at<JobDoc>(key) as JobDoc).resumes).toBeUndefined();
});

it('[R-IMP-001] a column fix is refused when the import changed while the file was being read', async () => {
  const w = worldWithDirectory();
  const r = await start(w, 'schedule', [
    [...NOSEC, 'Part'],
    [...NOSEC_ROW, '07'],
  ]);
  const issue = (await listIssues(w.admin, UNIT_PATH, r.importId, w.deps)).issues.find(
    (i) => i.code === 'MISSING_SECTION',
  );
  const key = `${UNIT_PATH}/imports/${r.importId}`;
  let calls = 0;
  const inner = w.deps.runtime;
  const deps = {
    ...w.deps,
    runtime: {
      transact: async <T>(fn: Parameters<typeof inner.transact<T>>[0]): Promise<T> => {
        const out = await inner.transact(fn);
        const job = w.db.at<JobDoc>(key) as JobDoc;
        if (++calls === 2) w.db.seed(key, { ...job, updatedAt: '2030-01-01T00:00:00.000Z' });
        return out;
      },
    },
  };
  const fix = { type: 'map_column', column: 'J', field: 'section', hostsFileRef: hostsFile(w) };
  const input = { unitPath: UNIT_PATH, importId: r.importId, issueId: issue?.id as string, fix };
  expect(await code(applyFix(w.admin, input, deps))).toBe('WRONG_STATE');
});
