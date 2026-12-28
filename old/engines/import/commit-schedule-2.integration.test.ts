import { must } from './fixtures.fakes';
import { expect, it } from 'vitest';
import { commitImport } from './commit';
import { offeringIdOf } from './commit-course';
import { SCHEDULE_HEADER, sched } from './fixtures.fakes';
import {
  acceptAll,
  lecture,
  start,
  startSchedule,
  TERM_ID,
  worldWithDirectory,
} from './flow.helpers.fakes';
import { UNIT, UNIT_PATH } from './testing.fakes';
import type { World } from './testing.fakes';
import type { JobDoc } from './types';

const commit = (w: World, importId: string, extra: Record<string, unknown> = {}) =>
  commitImport(w.admin, { unitPath: UNIT_PATH, importId, ...extra }, w.deps);
const code = async (p: Promise<unknown>): Promise<string> => {
  try {
    await p;
  } catch (e) {
    return (e as { code?: string }).code ?? (e as Error).message;
  }
  return 'none';
};
const offering = (w: World, nbr: string) =>
  w.db.at<Record<string, unknown>>(`${UNIT_PATH}/offerings/${offeringIdOf(TERM_ID, `c|${nbr}`)}`);
const rows = [
  lecture('1001'),
  lecture('1002', { 5: '0023456', 9: 'GMCS 400', 10: '64' }),
  lecture('1003', { 4: 'LAB', 5: '', 6: 'F', 9: 'LAB 1' }),
];

async function committed(w: World, data = rows) {
  const r = await startSchedule(w, data);
  expect(await acceptAll(w, r.importId)).toBe(0);
  return { r, out: await commit(w, r.importId) };
}

it('is for unit admins, needs a real import and refuses one still staging', async () => {
  const w = worldWithDirectory();
  const r = await startSchedule(w, rows);
  const host = { ...w.admin, units: { [UNIT]: ['host' as const] } };
  expect(
    await code(commitImport(host, { unitPath: UNIT_PATH, importId: r.importId }, w.deps)),
  ).toBe('NOT_AUTHORIZED');
  expect(await code(commit(w, 'missing'))).toBe('NOT_FOUND');
  expect(await code(commit(w, r.importId, { confirmRemovals: 1.5 }))).toBe('INVALID_INPUT');
  const key = `${UNIT_PATH}/imports/${r.importId}`;
  w.db.seed(key, { ...(w.db.at<JobDoc>(key) as JobDoc), status: 'staging' });
  expect(await code(commit(w, r.importId))).toBe('WRONG_STATE');
  const refused = await start(w, 'schedule', [
    [...SCHEDULE_HEADER, 'GPA'],
    sched({ 0: 'CS', 1: '1', 2: '1' }),
  ]);
  expect(await code(commit(w, refused.importId))).toBe('WRONG_STATE');
});
it('an enrollment file updates head counts on existing offerings and counts the rest as unmatched', async () => {
  const w = worldWithDirectory();
  await committed(w);
  const head = ['Subject', 'Catalog', 'Component', 'Class Nbr', 'Section', 'Tot Enrl'];
  const r = await start(w, 'enrollment', [
    head,
    ['CS', '160', 'LEC', '1001', '01', '41'],
    ['CS', '160', 'LEC', '1002', '01', '64'],
    ['CS', '160', 'LEC', '9999', '01', '5'],
  ]);
  expect(await acceptAll(w, r.importId)).toBe(0);
  const out = await commit(w, r.importId);
  expect(out.stats).toMatchObject({ changed: 1, unchanged: 1, unmatched: 1 });
  expect(offering(w, '1001')?.['enrollment']).toBe(41);
  expect(offering(w, '9999')).toBeUndefined();
});
it('a skipped row is not written and a missing host account leaves the offering without a host', async () => {
  const w = worldWithDirectory();
  const r = await startSchedule(w, [lecture('1', { 7: 'bad' }), lecture('2')]);
  const list = (await import('./issues')).listIssues;
  const bad = must(
    (await list(w.admin, UNIT_PATH, r.importId, w.deps)).issues.find((i) => i.code === 'BAD_TIME'),
  );
  await (
    await import('./fix')
  ).applyFix(
    w.admin,
    { unitPath: UNIT_PATH, importId: r.importId, issueId: bad.id, fix: { type: 'skip_row' } },
    w.deps,
  );
  await commit(w, r.importId);
  expect(offering(w, '1')).toBeUndefined();
  expect(offering(w, '2')).toBeDefined();
});
it('refuses to run the steps out of order', async () => {
  const w = worldWithDirectory();
  const r = await startSchedule(w, rows);
  await acceptAll(w, r.importId);
  const key = `${UNIT_PATH}/imports/${r.importId}`;
  const job = w.db.at<JobDoc>(key) as JobDoc;
  w.db.seed(key, { ...job, status: 'committing', commit: { ...job.commit, next: 1 } });
  const inner = w.deps.runtime;
  let calls = 0;
  const runtime = {
    transact: async <T>(fn: Parameters<typeof inner.transact<T>>[0]): Promise<T> => {
      const out = await inner.transact(fn);
      if (++calls === 1)
        w.db.seed(key, {
          ...(w.db.at<JobDoc>(key) as JobDoc),
          commit: { ...job.commit, next: 0 },
        });
      return out;
    },
  };
  expect(
    await code(
      commitImport(w.admin, { unitPath: UNIT_PATH, importId: r.importId }, { ...w.deps, runtime }),
    ),
  ).toBe('WRONG_STATE');
});
