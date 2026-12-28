import { expect, it } from 'vitest';
import { applyFix } from './fix';
import { listIssues } from './issues';
import { offeringIdOf } from './commit-course';
import {
  acceptAll,
  commitRoster,
  lecture,
  startSchedule,
  TERM_ID,
  worldWithDirectory,
} from './flow.helpers.fakes';
import { UNIT_PATH } from './testing.fakes';

const offering = (w: ReturnType<typeof worldWithDirectory>, nbr: string) =>
  w.db.at<{ hostsPending: boolean; hostIds: string[]; noEvents: boolean }>(
    `${UNIT_PATH}/offerings/${offeringIdOf(TERM_ID, `c|${nbr}`)}`,
  );

it('[R-IMP-024] an accepted unmatched instructor commits with hostsPending, and a host clears it', async () => {
  const w = worldWithDirectory();
  const r = await startSchedule(w, [lecture('1', { 5: '0099999' }), lecture('2')]);
  const list = await listIssues(w.admin, UNIT_PATH, r.importId, w.deps);
  expect(list.issues.find((i) => i.code === 'INSTRUCTOR_UNMATCHED')?.fixes).toContain('accept');
  expect(await acceptAll(w, r.importId)).toBe(0);
  await commitRoster(w, r.importId);
  expect(offering(w, '1')).toMatchObject({ hostsPending: true, hostIds: [], noEvents: false });
  expect(offering(w, '2')).toMatchObject({ hostsPending: false });
  expect(offering(w, '2')?.hostIds).toHaveLength(1);
});
it('[R-IMP-024] a course marked as having no events is not pending a host', async () => {
  const w = worldWithDirectory();
  const r = await startSchedule(w, [lecture('1', { 5: '' })]);
  const issue = (await listIssues(w.admin, UNIT_PATH, r.importId, w.deps)).issues.find(
    (i) => i.code === 'NO_INSTRUCTOR',
  );
  await applyFix(
    w.admin,
    {
      unitPath: UNIT_PATH,
      importId: r.importId,
      issueId: issue?.id,
      fix: { type: 'mark_no_events' },
    },
    w.deps,
  );
  await commitRoster(w, r.importId);
  expect(offering(w, '1')).toMatchObject({ hostsPending: false, noEvents: true });
});
