import { expect, it } from 'vitest';
import { commitImport } from './commit';
import { offeringIdOf } from './commit-course';
import { applyDueRemovals } from './commit-removal';
import {
  acceptAll,
  lecture,
  person,
  section,
  startRoster,
  startSchedule,
  TERM_ID,
  worldWithDirectory,
} from './flow.helpers.fakes';
import { dueOf, duePath, emailIndexPath, enrollmentPath } from './paths';
import type { ImportDeps } from './ports';
import { ORG, UNIT, UNIT_PATH } from './testing.fakes';
import type { World } from './testing.fakes';

const pidOf = (w: World, email: string): string =>
  (w.db.at<{ pid: string }>(emailIndexPath(ORG, email)) as { pid: string }).pid;
const off = (nbr: string) => offeringIdOf(TERM_ID, `c|${nbr}`);

async function setup(): Promise<World> {
  const w = worldWithDirectory();
  w.db.now = new Date('2027-02-01T12:00:00.000Z');
  const s = await startSchedule(w, [
    lecture('1001'),
    lecture('1002', { 7: '01:00 PM', 8: '02:15 PM' }),
  ]);
  await acceptAll(w, s.importId);
  await commitImport(w.admin, { unitPath: UNIT_PATH, importId: s.importId }, w.deps);
  return w;
}
async function roster(w: World, rows: readonly (readonly string[])[], deps?: ImportDeps) {
  const r = await startRoster(w, rows);
  await acceptAll(w, r.importId);
  const input = { unitPath: UNIT_PATH, importId: r.importId, confirmRemovals: 0 };
  await commitImport(w.admin, input, deps ?? w.deps);
}
const both = [
  ...person('One', 'one@campus.test', [
    section('1001'),
    section('1002', 'MW', '01:00 PM', '02:15 PM'),
  ]),
];
const one = [...person('One', 'one@campus.test', [section('1001')])];

it('[R-IMP-018] a re-import deletes the enrollments that are no longer on the roster', async () => {
  const w = await setup();
  await roster(w, both);
  const pid = pidOf(w, 'one@campus.test');
  w.db.seed(enrollmentPath(ORG, pid, 'other-unit'), {
    unitId: 'u9',
    termId: TERM_ID,
    offeringId: 'x',
  });
  w.db.seed(enrollmentPath(ORG, pid, 'other-term'), {
    unitId: UNIT,
    termId: 'told',
    offeringId: 'y',
  });
  expect(w.db.at(enrollmentPath(ORG, pid, off('1002')))).toBeDefined();
  await roster(w, one);
  expect(w.db.at(enrollmentPath(ORG, pid, off('1001')))).toBeDefined();
  expect(w.db.at(enrollmentPath(ORG, pid, off('1002')))).toBeUndefined();
  expect(w.db.at(enrollmentPath(ORG, pid, 'other-unit'))).toBeDefined();
  expect(w.db.at(enrollmentPath(ORG, pid, 'other-term'))).toBeDefined();
});
it('[R-IMP-019] a legal hold keeps the old enrollments', async () => {
  const w = await setup();
  await roster(w, both);
  const held: ImportDeps = { ...w.deps, holds: () => Promise.resolve([{ category: 'imports' }]) };
  await roster(w, one, held);
  const pid = pidOf(w, 'one@campus.test');
  expect(w.db.at(enrollmentPath(ORG, pid, off('1002')))).toBeDefined();
});
it('[R-IMP-018] due removals are found by term, however many other terms are waiting', async () => {
  const w = worldWithDirectory();
  w.db.now = new Date('2027-01-10T12:00:00.000Z');
  const mails = ['a@campus.test', 'b@campus.test'];
  await roster(
    w,
    mails.flatMap((e) => person(e, e)),
  );
  const again = await startRoster(w, person('a', 'a@campus.test'));
  await acceptAll(w, again.importId);
  await commitImport(
    w.admin,
    {
      unitPath: UNIT_PATH,
      importId: again.importId,
      confirmRemovals: 1,
      confirmRemovalsAgain: true,
    },
    w.deps,
  );
  for (let i = 0; i < 40; i++)
    w.db.seed(duePath(ORG, UNIT, 't1other', `k${i}`), { termId: 't1other', dueOn: '2027-01-01' });
  w.db.now = new Date('2027-01-20T12:00:00.000Z');
  expect(await applyDueRemovals(w.admin, UNIT_PATH, TERM_ID, w.deps)).toBe(1);
  expect(w.db.under(`${dueOf(ORG, UNIT)}/`)).toHaveLength(40);
});
it('enrollments carry the enrollment retention category, and the roster commit entry names it', async () => {
  const w = await setup();
  await roster(w, both);
  const pid = pidOf(w, 'one@campus.test');
  expect(w.db.at(enrollmentPath(ORG, pid, off('1001')))).toMatchObject({ category: 'enrollment' });
  const entries = w.db
    .under(`orgs/${ORG}/audit/`)
    .map((p) => w.db.at(p) as { action: string; categories?: string[] });
  const done = entries.filter((e) => e.action === 'import.committed');
  expect(done.map((e) => e.categories)).toEqual([['imports'], ['imports', 'enrollment']]);
});
