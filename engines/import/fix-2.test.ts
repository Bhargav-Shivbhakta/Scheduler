import { must } from './fixtures.fakes';
import { expect, it } from 'vitest';
import { applyFix } from './fix';
import { csvOf, SCHEDULE_HEADER } from './fixtures.fakes';
import { hostsFile, startRoster, person, start, worldWithDirectory } from './flow.helpers.fakes';
import { listIssues } from './issues';
import { UNIT_PATH } from './testing.fakes';
import type { World } from './testing.fakes';
import type { CourseRow, JobDoc } from './types';

const fix = (w: World, importId: string, issueId: string, f: Record<string, unknown>) =>
  applyFix(w.admin, { unitPath: UNIT_PATH, importId, issueId, fix: f }, w.deps);
const code = async (p: Promise<unknown>): Promise<string> => {
  try {
    await p;
  } catch (e) {
    return (e as { code?: string }).code ?? 'ERR';
  }
  return 'none';
};
const rowOf = (w: World, id: string, i: number): CourseRow => {
  const chunk = w.db.at<{ rows: CourseRow[] }>(`${UNIT_PATH}/imports/${id}/rows/0`);
  return chunk?.rows[i] as CourseRow;
};

const header = SCHEDULE_HEADER.filter((h) => h !== 'Section' && h !== 'Class Nbr');
const row = (extra: string[] = []) => [
  'CS',
  '160',
  'LEC',
  '0012345',
  'MW',
  '09:30 AM',
  '10:45 AM',
  'GMCS 333',
  '40',
  ...extra,
];
it('[R-IMP-001] a column the admin names replaces the rows and issues, from the stored file', async () => {
  const w = worldWithDirectory();
  const r = await start(w, 'schedule', [[...header, 'Part'], row(['07'])]);
  const before = await listIssues(w.admin, UNIT_PATH, r.importId, w.deps);
  const issue = must(before.issues.find((i) => i.code === 'MISSING_SECTION'));
  expect(before.issues.find((i) => i.code === 'COLUMN_IGNORED' && i.column === 'J')).toBeDefined();
  const out = await fix(w, r.importId, issue.id, {
    type: 'map_column',
    column: 'J',
    field: 'section',
    hostsFileRef: hostsFile(w),
  });
  expect(out.open).toBe(1);
  expect(w.files.files.size).toBe(1);
  const after = await listIssues(w.admin, UNIT_PATH, r.importId, w.deps);
  expect(after.status).toBe('review');
  expect(after.issues.map((i) => i.code)).not.toContain('MISSING_SECTION');
  expect(after.issues.find((i) => i.column === 'J')).toBeUndefined();
  expect(rowOf(w, r.importId, 0).section).toBe('07');
});
it('rebuilds the removal list for a roster and refuses bad mappings', async () => {
  const w = worldWithDirectory();
  const rosterHeader = ['Who', 'Email'];
  const r = await start(w, 'roster', [rosterHeader, ['Test One', 'one@campus.test']]);
  const list = await listIssues(w.admin, UNIT_PATH, r.importId, w.deps);
  const missing = must(
    list.issues.find((i) => i.code === 'MISSING_REQUIRED_COLUMN' && i.column === 'displayName'),
  );
  expect(
    await code(fix(w, r.importId, missing.id, { type: 'map_column', column: 'A', field: 'room' })),
  ).toBe('INVALID_INPUT');
  expect(
    await code(
      fix(w, r.importId, missing.id, { type: 'map_column', column: 5, field: 'displayName' }),
    ),
  ).toBe('INVALID_INPUT');
  expect(
    await code(
      fix(w, r.importId, 'nope', { type: 'map_column', column: 'A', field: 'displayName' }),
    ),
  ).toBe('INVALID_INPUT');
  const out = await fix(w, r.importId, missing.id, {
    type: 'map_column',
    column: 'A',
    field: 'displayName',
  });
  expect(out.open).toBe(1);
});
it('refuses a mapping that makes the file banned and a job whose file is gone', async () => {
  const w = worldWithDirectory();
  const r = await start(w, 'schedule', [[...header, 'Notes'], row(['F-1'])]);
  expect(r.status).toBe('refused');
  const ok = await start(w, 'schedule', [[...header, 'Note'], row(['fine'])]);
  const issue = must(
    (await listIssues(w.admin, UNIT_PATH, ok.importId, w.deps)).issues.find(
      (i) => i.code === 'MISSING_SECTION',
    ),
  );
  const key = `${UNIT_PATH}/imports/${ok.importId}`;
  w.db.seed(key, { ...(w.db.at<JobDoc>(key) as JobDoc), fileRef: null });
  expect(
    await code(
      fix(w, ok.importId, issue.id, { type: 'map_column', column: 'J', field: 'section' }),
    ),
  ).toBe('INVALID_INPUT');
});
it('[R-PRV-004] a file swapped for a banned one after review is refused when re-read', async () => {
  const w = worldWithDirectory();
  const r = await start(w, 'schedule', [[...header, 'Part'], row(['07'])]);
  const issue = must(
    (await listIssues(w.admin, UNIT_PATH, r.importId, w.deps)).issues.find(
      (i) => i.code === 'MISSING_SECTION',
    ),
  );
  const key = `${UNIT_PATH}/imports/${r.importId}`;
  const ref = (w.db.at<JobDoc>(key) as JobDoc).fileRef as string;
  w.files.files.set(ref, csvOf([[...header, 'Part', 'GPA'], row(['07', '4.0'])]));
  expect(
    await code(fix(w, r.importId, issue.id, { type: 'map_column', column: 'J', field: 'section' })),
  ).toBe('INVALID_INPUT');
});
it('a value that looks like a code in a mapped section column is not a visa', async () => {
  const w = worldWithDirectory();
  const r = await start(w, 'schedule', [[...header, 'Zone'], row(['M1'])]);
  expect(r.status).toBe('refused');
});
it('a roster mapping with people keeps the staged people', async () => {
  const w = worldWithDirectory();
  const r = await startRoster(w, person('Test One', 'one@campus.test'));
  expect(r.counts.people).toBe(1);
});
