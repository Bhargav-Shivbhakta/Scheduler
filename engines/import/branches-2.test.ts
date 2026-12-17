import { must } from './fixtures.fakes';
import { expect, it } from 'vitest';
import { commitImport } from './commit';
import { applyFix } from './fix';
import { SCHEDULE_HEADER, sched } from './fixtures.fakes';
import { acceptAll, lecture, start, startSchedule, worldWithDirectory } from './flow.helpers.fakes';
import { listIssues } from './issues';
import * as paths from './paths';
import { ORG, UNIT, UNIT_PATH } from './testing.fakes';

it('a mapping fix with no domain list on the organization fails closed', async () => {
  const w = worldWithDirectory();
  const header = SCHEDULE_HEADER.filter((h) => h !== 'Section');
  const row = sched({
    0: 'CS',
    1: '1',
    2: '5',
    4: 'LEC',
    5: '0012345',
    6: 'M',
    7: '09:00 AM',
    8: '10:00 AM',
    9: 'A',
    10: '3',
  }).filter((_, i) => i !== 3);
  const r = await start(w, 'schedule', [header, row]);
  const issue = must(
    (await listIssues(w.admin, UNIT_PATH, r.importId, w.deps)).issues.find(
      (i) => i.code === 'MISSING_SECTION',
    ),
  );
  w.db.seed(`orgs/${ORG}`, { slug: 'test', agreementSignedAt: new Date() });
  const out = await applyFix(
    w.admin,
    {
      unitPath: UNIT_PATH,
      importId: r.importId,
      issueId: issue.id,
      fix: { type: 'map_column', column: 'K', field: 'section' },
    },
    w.deps,
  );
  expect(out.open).toBeGreaterThan(0);
});
it('[R-IMP-018] two commits racing finish once: the slower one finds every step done', async () => {
  const w = worldWithDirectory();
  const r = await startSchedule(w, [lecture('1'), lecture('2')]);
  await acceptAll(w, r.importId);
  const inner = w.deps.runtime;
  let calls = 0;
  const runtime = {
    transact: async <T>(fn: Parameters<typeof inner.transact<T>>[0]): Promise<T> => {
      const out = await inner.transact(fn);
      if (++calls === 1)
        await commitImport(w.admin, { unitPath: UNIT_PATH, importId: r.importId }, w.deps);
      return out;
    },
  };
  const out = await commitImport(
    w.admin,
    { unitPath: UNIT_PATH, importId: r.importId },
    { ...w.deps, runtime },
  );
  expect(out.stats).toMatchObject({ added: 3 });
  expect(w.db.under(`${UNIT_PATH}/offerings`)).toHaveLength(2);
});
it('path helpers build the documents the engine owns', () => {
  expect(paths.jobsOf(ORG, UNIT)).toBe(`orgs/${ORG}/units/${UNIT}/imports`);
  expect(paths.orgPath(ORG)).toBe(`orgs/${ORG}`);
  expect(paths.isId('a-b_1')).toBe(true);
});
