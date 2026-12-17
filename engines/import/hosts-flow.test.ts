import { expect, it } from 'vitest';
import { csvOf, put, SCHEDULE_HEADER } from './fixtures.fakes';
import { acceptAll, lecture, start, TERM, TERM_ID, worldWithDirectory } from './flow.helpers.fakes';
import { hostsFile } from './flow.helpers.fakes';
import { listIssues } from './issues';
import { previewHosts } from './hosts-preview';
import { commitImport } from './commit';
import { startImport } from './start';
import { ORG, UNIT_PATH } from './testing.fakes';
import type { World } from './testing.fakes';

const code = async (p: Promise<unknown>): Promise<string> => {
  try {
    await p;
  } catch (e) {
    return (e as { code?: string }).code ?? 'ERR';
  }
  return 'none';
};
const everything = (w: World) => JSON.stringify([...w.db.docs.values()]);

it('[R-IMP-010] matches IDs to emails in the same call and destroys both files', async () => {
  const w = worldWithDirectory();
  const r = await start(w, 'schedule', [SCHEDULE_HEADER, lecture('1')]);
  expect(r.status).toBe('review');
  expect(w.files.files.size).toBe(1);
  const hostsRecord = w.db.under(`orgs/${ORG}/destructionRecords/`).map((p) => w.db.at(p));
  expect(hostsRecord).toContainEqual(expect.objectContaining({ reason: 'matched' }));
  expect(w.files.removed.some((f) => f.includes('/h'))).toBe(true);
});
it('[R-IMP-011] stores, hashes and caches no faculty ID anywhere', async () => {
  const w = worldWithDirectory();
  const r = await start(w, 'schedule', [
    SCHEDULE_HEADER,
    lecture('1'),
    lecture('2', { 5: '0023456' }),
  ]);
  const dump = everything(w);
  expect(dump).not.toContain('0012345');
  expect(dump).not.toContain('0023456');
  expect(dump).toContain('prof.one@campus.test');
  const list = JSON.stringify(await listIssues(w.admin, UNIT_PATH, r.importId, w.deps));
  expect(list).not.toContain('0012345');
});
it('[R-IMP-011] the host preview shows email or name, never the ID', async () => {
  const w = worldWithDirectory();
  const r = await start(w, 'schedule', [
    SCHEDULE_HEADER,
    lecture('1'),
    lecture('2'),
    lecture('3', { 5: '0099999' }),
  ]);
  const page = await previewHosts(w.admin, UNIT_PATH, r.importId, w.deps);
  expect(page.hosts).toEqual([{ email: 'prof.one@campus.test', name: null, sections: 2 }]);
  expect(page.nextCursor).toBeNull();
  expect(JSON.stringify(page)).not.toContain('0012345');
  expect(JSON.stringify(page)).not.toContain('0099999');
});
it('[R-IMP-011] a miss stays INSTRUCTOR_UNMATCHED and blocks the commit', async () => {
  const w = worldWithDirectory();
  const r = await start(w, 'schedule', [SCHEDULE_HEADER, lecture('1', { 5: '0099999' })]);
  const list = await listIssues(w.admin, UNIT_PATH, r.importId, w.deps);
  expect(list.issues.map((i) => i.code)).toContain('INSTRUCTOR_UNMATCHED');
  expect(list.open).toBeGreaterThan(0);
  const input = { unitPath: UNIT_PATH, importId: r.importId };
  expect(await code(commitImport(w.admin, input, w.deps))).toBe('OPEN_ISSUES');
});
it('[R-IMP-011] without a faculty file no ID is matched', async () => {
  const w = worldWithDirectory();
  const fileRef = put(w.files, csvOf([SCHEDULE_HEADER, lecture('1')]), 'solo');
  const input = { unitPath: UNIT_PATH, kind: 'schedule', fileRef, termId: TERM_ID, term: TERM };
  const r = await startImport(w.admin, input, w.deps);
  const list = await listIssues(w.admin, UNIT_PATH, r.importId, w.deps);
  expect(list.issues.map((i) => i.code)).toContain('INSTRUCTOR_UNMATCHED');
});
it('[R-IMP-011] the faculty file may be sent only for the unit doing the import', async () => {
  const w = worldWithDirectory();
  const fileRef = put(w.files, csvOf([SCHEDULE_HEADER, lecture('1')]), 'main');
  const other = `orgs/${ORG}/imports/u2/${hostsFile(w).split('/').pop()}`;
  const input = {
    unitPath: UNIT_PATH,
    kind: 'schedule',
    fileRef,
    hostsFileRef: other,
    termId: TERM_ID,
    term: TERM,
  };
  expect(await code(startImport(w.admin, input, w.deps))).toBe('INVALID_INPUT');
});
it('[R-IMP-010] a faculty file with a banned column is refused whole and deleted', async () => {
  const w = worldWithDirectory();
  const fileRef = put(w.files, csvOf([SCHEDULE_HEADER, lecture('1')]), 'main2');
  const hostsFileRef = put(
    w.files,
    csvOf([
      ['Faculty ID', 'University Email', 'Student ID'],
      ['0012345', 'a@campus.test', '1'],
    ]),
    'hbad',
  );
  const input = {
    unitPath: UNIT_PATH,
    kind: 'schedule',
    fileRef,
    hostsFileRef,
    termId: TERM_ID,
    term: TERM,
  };
  const r = await startImport(w.admin, input, w.deps);
  expect(r).toMatchObject({ status: 'refused', refusal: 'student_id' });
  expect(w.files.files.size).toBe(0);
  const reasons = w.db
    .under(`orgs/${ORG}/destructionRecords/`)
    .map((p) => (w.db.at(p) as { reason: string }).reason);
  expect(reasons).toContain('refused');
  expect(reasons).not.toContain('matched');
});
it('[R-IMP-010] a roster never takes a faculty file', async () => {
  const w = worldWithDirectory();
  const fileRef = put(w.files, csvOf([['a']]), 'r1');
  const input = {
    unitPath: UNIT_PATH,
    kind: 'roster',
    fileRef,
    hostsFileRef: hostsFile(w),
    termId: TERM_ID,
    term: TERM,
    defaultGradingMinutesPerWeek: 600,
  };
  expect(await code(startImport(w.admin, input, w.deps))).toBe('INVALID_INPUT');
});
it('[R-IMP-010] a faculty file without the two columns is a bad file and is deleted', async () => {
  const w = worldWithDirectory();
  const fileRef = put(w.files, csvOf([SCHEDULE_HEADER, lecture('1')]), 'main3');
  const hostsFileRef = put(
    w.files,
    csvOf([
      ['Faculty ID', 'Colour'],
      ['1', 'red'],
    ]),
    'hno',
  );
  const input = {
    unitPath: UNIT_PATH,
    kind: 'schedule',
    fileRef,
    hostsFileRef,
    termId: TERM_ID,
    term: TERM,
  };
  expect(await code(startImport(w.admin, input, w.deps))).toBe('BAD_FILE');
  expect(w.files.files.size).toBe(0);
});
it('[R-IMP-011] an accepted import commits with the matched host and no ID left', async () => {
  const w = worldWithDirectory();
  const r = await start(w, 'schedule', [SCHEDULE_HEADER, lecture('1')]);
  await acceptAll(w, r.importId);
  await commitImport(w.admin, { unitPath: UNIT_PATH, importId: r.importId }, w.deps);
  expect(everything(w)).not.toContain('0012345');
});
