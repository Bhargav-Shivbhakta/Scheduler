import { expect, it } from 'vitest';
import { readHostsFile } from './analyze-hosts';
import { ImportError, isImportError } from './errors';
import { applyFix } from './fix';
import { csvOf } from './fixtures.fakes';
import { lecture, startSchedule, worldWithDirectory } from './flow.helpers.fakes';
import { listIssues } from './issues';
import { personPath } from './paths';
import { refusedHeader } from './refuse';
import { cleanInput } from './start-input';
import { ORG, UNIT, UNIT_PATH } from './testing.fakes';
import type { World } from './testing.fakes';
import { requestUpload } from './upload-url';

const code = async (p: Promise<unknown>): Promise<string> => {
  try {
    await p;
  } catch (e) {
    return (e as { code?: string }).code ?? 'ERR';
  }
  return 'none';
};

it('[R-IMP-010] a faculty file with the ID column last skips a row that ends early', () => {
  const out = readHostsFile(csvOf([['University Email', 'Faculty ID'], ['a@campus.test']]), [
    'campus.test',
  ]);
  expect(out.refused === null && out.skipped).toBe(1);
});

it('[R-IMP-010] a faculty file skips rows with no ID, a bad email or missing cells', () => {
  const out = readHostsFile(
    csvOf([
      ['Faculty ID', 'University Email'],
      ['', 'a@campus.test'],
      ['7', 'b@elsewhere.test'],
      ['8'],
      ['9', 'c@campus.test'],
    ]),
    ['campus.test'],
  );
  expect(out.refused).toBeNull();
  if (out.refused === null) {
    expect(out.skipped).toBe(3);
    expect([...out.emails]).toEqual([['9', 'c@campus.test']]);
  }
});

it('[R-IMP-014] the upload link is for a unit admin, names the object itself and expires in 10 minutes', async () => {
  const w = worldWithDirectory();
  const a = await requestUpload(w.admin, { unitPath: UNIT_PATH, format: 'csv' }, w.deps);
  const b = await requestUpload(w.admin, { unitPath: UNIT_PATH, format: 'xlsx' }, w.deps);
  expect(a.fileRef).toMatch(new RegExp(`^orgs/${ORG}/imports/${UNIT}/u[a-z0-9]+$`));
  expect(a.fileRef).not.toBe(b.fileRef);
  expect(a).toMatchObject({
    maxBytes: 5 * 1024 * 1024,
    contentType: 'text/csv',
    expiresInSeconds: 600,
  });
  expect(b.contentType).toContain('spreadsheetml');
  expect(a.url).toContain(a.fileRef);
  const host = { ...w.admin, units: { [UNIT]: ['host' as const] } };
  expect(await code(requestUpload(host, { unitPath: UNIT_PATH, format: 'csv' }, w.deps))).toBe(
    'NOT_AUTHORIZED',
  );
  for (const bad of [
    { unitPath: UNIT_PATH, format: 'pdf' },
    { unitPath: UNIT_PATH, format: 'csv', fileRef: 'x' },
  ])
    expect(await code(requestUpload(w.admin, bad, w.deps))).toBe('INVALID_INPUT');
  expect(await code(requestUpload(w.admin, null, w.deps))).toBe('INVALID_INPUT');
});

it('[R-IMP-014] a bad request body is refused by the input check itself', () => {
  expect(() => cleanInput(null)).toThrow(ImportError);
  expect(isImportError(new ImportError('BAD_FILE', 'x'))).toBe(true);
  expect(isImportError(new Error('x'))).toBe(false);
});

it('[R-IMP-012] a social security header refuses the file', () => {
  expect(refusedHeader('roster', 'Social Security Number')).toBe('student_id');
  expect(refusedHeader('roster', 'SSN')).toBe('student_id');
  expect(refusedHeader('roster', 'Employee SSN Last 4')).toBe('student_id');
});

async function twoInstructorless(): Promise<{ w: World; importId: string }> {
  const w = worldWithDirectory();
  const r = await startSchedule(w, [lecture('1', { 5: '' })]);
  return { w, importId: r.importId };
}
const assign = (w: World, importId: string, issueId: string, fix: Record<string, unknown>) =>
  applyFix(w.admin, { unitPath: UNIT_PATH, importId, issueId, fix }, w.deps);

it('[R-IMP-011] choosing a person settles an unmatched instructor with that person\u2019s email', async () => {
  const { w, importId } = await twoInstructorless();
  w.db.seed(personPath(ORG, 'pAAA'), {
    emailLower: 'dr@campus.test',
    displayName: 'Dr A',
    status: 'active',
  });
  w.db.seed(personPath(ORG, 'pOFF'), {
    emailLower: 'off@campus.test',
    displayName: 'Off',
    status: 'inactive',
  });
  const issue = (await listIssues(w.admin, UNIT_PATH, importId, w.deps)).issues.find(
    (i) => i.code === 'NO_INSTRUCTOR',
  );
  const id = issue?.id as string;
  expect(
    await code(assign(w, importId, id, { type: 'assign_instructor', personId: 'pNONE' })),
  ).toBe('INVALID_INPUT');
  expect(await code(assign(w, importId, id, { type: 'assign_instructor', personId: 'pOFF' }))).toBe(
    'INVALID_INPUT',
  );
  await assign(w, importId, id, { type: 'assign_instructor', personId: 'pAAA' });
  const rows = w.db.at<{ rows: { instructorEmail: string }[] }>(
    `${UNIT_PATH}/imports/${importId}/rows/0`,
  );
  expect(rows?.rows[0]?.instructorEmail).toBe('dr@campus.test');
});
