import { expect, it } from 'vitest';
import { start, lecture, worldWithDirectory } from './flow.helpers.fakes';
import { SCHEDULE_HEADER } from './fixtures.fakes';
import { applyFix } from './fix';
import { listIssues } from './issues';
import { ORG, UNIT_PATH, makeWorld } from './testing.fakes';
import type { JobDoc } from './types';

const HEADER = ['Faculty ID', 'University Email'];
const ID = '0012345';
const hosts = (w: ReturnType<typeof makeWorld>, rows: string[][]) =>
  start(w, 'hosts', [HEADER, ...rows]);

it('[R-IMP-010] reads IDs as text with their leading zeros and hands pairs to the directory in memory', async () => {
  const w = makeWorld();
  const r = await hosts(w, [
    [ID, 'Prof.One@Campus.Test'],
    ['0099999', 'prof.two@campus.test'],
  ]);
  expect(r).toMatchObject({ status: 'committed', refusal: null, issues: 0 });
  expect(w.directory.registered).toEqual([
    { facultyId: ID, email: 'prof.one@campus.test' },
    { facultyId: '0099999', email: 'prof.two@campus.test' },
  ]);
});

it('[R-IMP-011] no ID appears in the job, the audit entry, staged rows or what is shown', async () => {
  const w = makeWorld();
  const r = await hosts(w, [[ID, 'prof.one@campus.test']]);
  const everything = JSON.stringify([...w.db.docs.entries()]);
  expect(everything).not.toContain(ID);
  expect(w.db.at<JobDoc>(`${UNIT_PATH}/imports/${r.importId}`)).toMatchObject({
    status: 'committed',
    counts: { rows: 1, people: 1 },
  });
  expect(w.db.under(`${UNIT_PATH}/imports/${r.importId}/rows`)).toEqual([]);
  expect(w.files.removed).toHaveLength(1);
});

it('skips rows with no ID or an email outside the organization and counts them', async () => {
  const w = makeWorld();
  await hosts(w, [
    ['', 'prof.one@campus.test'],
    [ID, 'prof.one@elsewhere.test'],
    ['0000001', 'not an email'],
    ['0000002', 'prof.two@campus.test'],
  ]);
  expect(w.directory.registered).toEqual([{ facultyId: '0000002', email: 'prof.two@campus.test' }]);
  const entry = w.db
    .under(`orgs/${ORG}/audit/`)
    .map((p) => w.db.at(p) as Record<string, unknown>)[0];
  expect(entry?.['action']).toBe('import.hostsLoaded');
  expect(entry?.['after']).toMatchObject({ kind: 'hosts', rows: 4, people: 1, skipped: 3 });
});

it('needs both columns', async () => {
  const w = makeWorld();
  await expect(
    start(w, 'hosts', [
      ['Faculty ID', 'Notes'],
      [ID, 'x'],
    ]),
  ).rejects.toMatchObject({
    code: 'BAD_FILE',
  });
});

it('[R-PRV-004] a student ID or visa column refuses the whole faculty file too', async () => {
  const w = makeWorld();
  const r = await start(w, 'hosts', [
    [...HEADER, 'Visa Status'],
    [ID, 'prof.one@campus.test', 'F-1'],
  ]);
  expect(r).toMatchObject({ status: 'refused', refusal: 'immigration' });
  expect(w.directory.registered).toEqual([]);
});

it('an instructor the directory does not know becomes an issue the admin settles by choosing a person', async () => {
  const w = worldWithDirectory();
  w.db.seed(`orgs/${ORG}/people/pchosen`, {
    emailLower: 'chosen@campus.test',
    displayName: 'Chosen Person',
    status: 'active',
  });
  const r = await start(w, 'schedule', [SCHEDULE_HEADER, lecture('1001', { 5: '0777777' })]);
  const issue = (await listIssues(w.admin, UNIT_PATH, r.importId, w.deps)).issues.find(
    (i) => i.code === 'INSTRUCTOR_UNMATCHED',
  );
  expect(issue?.fixes).toContain('assign_instructor');
  await applyFix(
    w.admin,
    {
      unitPath: UNIT_PATH,
      importId: r.importId,
      issueId: issue?.id,
      fix: { type: 'assign_instructor', personId: 'pchosen' },
    },
    w.deps,
  );
  const rows = w.db.under(`${UNIT_PATH}/imports/${r.importId}/rows`).map((p) => w.db.at(p));
  expect(JSON.stringify(rows)).toContain('chosen@campus.test');
  expect(JSON.stringify(rows)).not.toContain('0777777');
});

it('a chosen person who is missing or not active is refused', async () => {
  const w = worldWithDirectory();
  w.db.seed(`orgs/${ORG}/people/pgone`, {
    emailLower: 'g@campus.test',
    displayName: 'G',
    status: 'removed',
  });
  const r = await start(w, 'schedule', [SCHEDULE_HEADER, lecture('1001', { 5: '0777777' })]);
  const issue = (await listIssues(w.admin, UNIT_PATH, r.importId, w.deps)).issues[0];
  for (const personId of ['pgone', 'nobody', '../x'])
    await expect(
      applyFix(
        w.admin,
        {
          unitPath: UNIT_PATH,
          importId: r.importId,
          issueId: issue?.id,
          fix: { type: 'assign_instructor', personId },
        },
        w.deps,
      ),
    ).rejects.toMatchObject({ code: 'INVALID_INPUT' });
});

it('a row shorter than the header is skipped, not read as a match', async () => {
  const w = makeWorld();
  await hosts(w, [[ID], ['', '', 'extra'], ['0000002', 'prof.two@campus.test']]);
  expect(w.directory.registered).toEqual([{ facultyId: '0000002', email: 'prof.two@campus.test' }]);
});

it('reads the columns in either order, and a row that stops before the ID is skipped', async () => {
  const w = makeWorld();
  await start(w, 'hosts', [
    ['University Email', 'Faculty ID'],
    ['prof.one@campus.test'],
    ['prof.two@campus.test', '0000002'],
  ]);
  expect(w.directory.registered).toEqual([{ facultyId: '0000002', email: 'prof.two@campus.test' }]);
});
