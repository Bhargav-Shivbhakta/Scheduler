import { must } from './fixtures.fakes';
import { expect, it } from 'vitest';
import { applyFix } from './fix';
import { SCHEDULE_HEADER } from './fixtures.fakes';
import { acceptAll, lecture, startSchedule, start, worldWithDirectory } from './flow.helpers.fakes';
import { listIssues } from './issues';
import { UNIT, UNIT_PATH } from './testing.fakes';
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
const problems = [
  lecture('1', { 5: '' }),
  lecture('2', { 5: '0077777' }),
  lecture('3', { 9: 'ONLINE', 10: '80' }),
];

it('[R-IMP-002] lists every issue with its code, row, column and fixes, never a cell value', async () => {
  const w = worldWithDirectory();
  const r = await startSchedule(w, problems);
  const list = await listIssues(w.admin, UNIT_PATH, r.importId, w.deps);
  expect(list.status).toBe('review');
  expect(list.issues.map((i) => i.code)).toEqual(
    expect.arrayContaining(['NO_INSTRUCTOR', 'INSTRUCTOR_UNMATCHED', 'LARGE_ONLINE']),
  );
  expect(list.open).toBe(3);
  expect(JSON.stringify(list)).not.toContain('0077777');
  const unmatched = list.issues.find((i) => i.code === 'INSTRUCTOR_UNMATCHED');
  expect(unmatched).toMatchObject({ row: 3, instructorName: null });
});
it('shows the instructor name from the file for an unmatched instructor', async () => {
  const w = worldWithDirectory();
  const header = [...SCHEDULE_HEADER, 'Instructor'];
  const r = await start(w, 'schedule', [header, [...lecture('1', { 5: '0077777' }), 'Dr Test']]);
  const list = await listIssues(w.admin, UNIT_PATH, r.importId, w.deps);
  expect(list.issues.find((i) => i.code === 'INSTRUCTOR_UNMATCHED')?.instructorName).toBe(
    'Dr Test',
  );
});
it('is for unit admins and fails closed on a missing or malformed job', async () => {
  const w = worldWithDirectory();
  const r = await startSchedule(w);
  const host = { ...w.admin, units: { [UNIT]: ['host' as const] } };
  expect(await code(listIssues(host, UNIT_PATH, r.importId, w.deps))).toBe('NOT_AUTHORIZED');
  expect(await code(listIssues(w.admin, UNIT_PATH, 'nope', w.deps))).toBe('NOT_FOUND');
  expect(await code(listIssues(w.admin, UNIT_PATH, '../x', w.deps))).toBe('INVALID_INPUT');
  w.db.seed(`${UNIT_PATH}/imports/bad`, { orgId: 'o1', unitId: UNIT, kind: 'weird' });
  expect(await code(listIssues(w.admin, UNIT_PATH, 'bad', w.deps))).toBe('NOT_FOUND');
  w.db.docs.delete(`${UNIT_PATH}/imports/${r.importId}/rows/0`);
  w.db.seed(`${UNIT_PATH}/imports/m1`, {
    ...(w.db.at(`${UNIT_PATH}/imports/${r.importId}`) as object),
  });
});
it('fails closed when a staged chunk is missing', async () => {
  const w = worldWithDirectory();
  const r = await startSchedule(w, [lecture('1', { 5: '0077777' })]);
  w.db.docs.delete(`${UNIT_PATH}/imports/${r.importId}/rows/0`);
  expect(await code(listIssues(w.admin, UNIT_PATH, r.importId, w.deps))).toBe('NOT_FOUND');
});

it('[R-IMP-002] assign_instructor settles the instructor issues of that row only', async () => {
  const w = worldWithDirectory();
  const r = await startSchedule(w, problems);
  const list = await listIssues(w.admin, UNIT_PATH, r.importId, w.deps);
  const none = must(list.issues.find((i) => i.code === 'NO_INSTRUCTOR'));
  const out = await fix(w, r.importId, none.id, {
    type: 'assign_instructor',
    email: 'New.Prof@campus.test',
    name: 'New Prof',
  });
  expect(out.open).toBe(2);
  expect(rowOf(w, r.importId, 0)).toMatchObject({
    instructorEmail: 'new.prof@campus.test',
    instructorName: 'New Prof',
  });
});
it('assign_instructor keeps the file name when none is given and refuses a foreign domain', async () => {
  const w = worldWithDirectory();
  const r = await startSchedule(w, [lecture('1', { 5: '' })]);
  const issue = must((await listIssues(w.admin, UNIT_PATH, r.importId, w.deps)).issues[0]);
  expect(
    await code(
      fix(w, r.importId, issue.id, { type: 'assign_instructor', email: 'x@elsewhere.test' }),
    ),
  ).toBe('INVALID_INPUT');
  expect(await code(fix(w, r.importId, issue.id, { type: 'assign_instructor', email: '' }))).toBe(
    'INVALID_INPUT',
  );
  await fix(w, r.importId, issue.id, { type: 'assign_instructor', email: 'p@campus.test' });
  expect(rowOf(w, r.importId, 0).instructorName).toBeNull();
});
it('mark_no_events and confirm_in_person settle their issues', async () => {
  const w = worldWithDirectory();
  const r = await startSchedule(w, problems);
  const list = await listIssues(w.admin, UNIT_PATH, r.importId, w.deps);
  await fix(w, r.importId, must(list.issues.find((i) => i.code === 'NO_INSTRUCTOR')).id, {
    type: 'mark_no_events',
  });
  const large = must(list.issues.find((i) => i.code === 'LARGE_ONLINE'));
  expect(await code(fix(w, r.importId, large.id, { type: 'confirm_in_person', room: '' }))).toBe(
    'INVALID_INPUT',
  );
  await fix(w, r.importId, large.id, { type: 'confirm_in_person', room: 'PSFA 100' });
  expect(rowOf(w, r.importId, 0).noEvents).toBe(true);
  expect(rowOf(w, r.importId, 2)).toMatchObject({
    room: 'PSFA 100',
    online: false,
    confirmedInPerson: true,
  });
});
it('skip_row removes the row and settles every issue of it; accept settles only its own', async () => {
  const w = worldWithDirectory();
  const r = await startSchedule(w, [lecture('1', { 7: 'x', 5: '' }), lecture('2', { 5: '' })]);
  const list = await listIssues(w.admin, UNIT_PATH, r.importId, w.deps);
  await fix(w, r.importId, must(list.issues.find((i) => i.code === 'BAD_TIME')).id, {
    type: 'skip_row',
  });
  expect(rowOf(w, r.importId, 0).skipped).toBe(true);
  const after = await listIssues(w.admin, UNIT_PATH, r.importId, w.deps);
  expect(after.issues.filter((i) => i.row === 2 && i.status === 'open')).toEqual([]);
  expect(after.issues.find((i) => i.row === 3)?.status).toBe('open');
  expect(await acceptAll(w, r.importId)).toBe(0);
  expect(
    (await listIssues(w.admin, UNIT_PATH, r.importId, w.deps)).issues.find((i) => i.row === 3)
      ?.status,
  ).toBe('accepted');
});
it('refuses a fix the issue does not list, one already applied, and bad requests', async () => {
  const w = worldWithDirectory();
  const r = await startSchedule(w, problems);
  const list = await listIssues(w.admin, UNIT_PATH, r.importId, w.deps);
  const none = must(list.issues.find((i) => i.code === 'NO_INSTRUCTOR'));
  expect(await code(fix(w, r.importId, none.id, { type: 'skip_row' }))).toBe('INVALID_INPUT');
  expect(await code(fix(w, r.importId, 'nope', { type: 'accept' }))).toBe('INVALID_INPUT');
  await fix(w, r.importId, none.id, { type: 'accept' });
  expect(await code(fix(w, r.importId, none.id, { type: 'accept' }))).toBe('INVALID_INPUT');
  expect(
    await code(
      applyFix(w.admin, { unitPath: UNIT_PATH, importId: r.importId, issueId: none.id }, w.deps),
    ),
  ).toBe('INVALID_INPUT');
  const host = { ...w.admin, units: { [UNIT]: ['host' as const] } };
  expect(
    await code(
      applyFix(
        host,
        { unitPath: UNIT_PATH, importId: r.importId, issueId: none.id, fix: { type: 'accept' } },
        w.deps,
      ),
    ),
  ).toBe('NOT_AUTHORIZED');
});
it('refuses a fix after the commit has started', async () => {
  const w = worldWithDirectory();
  const r = await startSchedule(w, [lecture('1', { 5: '' })]);
  const key = `${UNIT_PATH}/imports/${r.importId}`;
  w.db.seed(key, { ...(w.db.at<JobDoc>(key) as JobDoc), status: 'committing' });
  expect(await code(fix(w, r.importId, 'NO_INSTRUCTOR:2:-', { type: 'accept' }))).toBe(
    'WRONG_STATE',
  );
});
