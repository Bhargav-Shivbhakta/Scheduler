import { must } from './fixtures.fakes';
import { expect, it } from 'vitest';
import { commitImport } from './commit';
import { acceptAll, person, startRoster, TERM_ID, worldWithDirectory } from './flow.helpers.fakes';
import { emailIndexPath, emailKey, personPath, removalPath, sourcePath } from './paths';
import { previewRemovals } from './preview';
import { ORG, UNIT, UNIT_PATH } from './testing.fakes';
import type { World } from './testing.fakes';
import type { JobDoc } from './types';

const emails = (n: number, from = 0): string[] =>
  Array.from({ length: n }, (_, i) => `p${from + i}@campus.test`);
const rowsOf = (list: string[]) => list.flatMap((e) => person(`Test ${e.split('@')[0]}`, e));
const pid = (w: World, email: string): string =>
  (w.db.at<{ pid: string }>(emailIndexPath(ORG, email)) as { pid: string }).pid;
const membership = (w: World, email: string) =>
  must(w.db.at<{ active: boolean; roles: string[] }>(`${UNIT_PATH}/memberships/${pid(w, email)}`));
const code = async (p: Promise<unknown>): Promise<string> => {
  try {
    await p;
  } catch (e) {
    return (e as { code?: string }).code ?? (e as Error).message;
  }
  return 'none';
};

async function roster(w: World, list: string[], confirm: Record<string, unknown> = {}) {
  const r = await startRoster(w, rowsOf(list));
  await acceptAll(w, r.importId);
  const out = await commitImport(
    w.admin,
    { unitPath: UNIT_PATH, importId: r.importId, ...confirm },
    w.deps,
  );
  return { r, out };
}
const running = (): World => {
  const w = worldWithDirectory();
  w.db.now = new Date('2027-02-01T12:00:00.000Z');
  return w;
};

it('shows who would lose access and needs the typed count before anyone does', async () => {
  const w = running();
  await roster(w, ['a@campus.test', 'b@campus.test', 'c@campus.test']);
  const r = await startRoster(w, rowsOf(['a@campus.test', 'c@campus.test']));
  const view = await previewRemovals(w.admin, UNIT_PATH, r.importId, w.deps);
  expect(view).toMatchObject({
    count: 1,
    needsSecondConfirmation: true,
    people: [{ personId: pid(w, 'b@campus.test'), displayName: 'Test b' }],
  });
  const commit = (extra: object) =>
    commitImport(w.admin, { unitPath: UNIT_PATH, importId: r.importId, ...extra }, w.deps);
  expect(await code(commit({}))).toBe('REMOVALS_NOT_CONFIRMED');
  expect(await code(commit({ confirmRemovals: 2 }))).toBe('REMOVALS_NOT_CONFIRMED');
  expect(membership(w, 'b@campus.test').active).toBe(true);
});
it('closes only the missing worker, through Identity, with a person-ID audit entry and a notice event', async () => {
  const w = running();
  await roster(w, ['a@campus.test', 'b@campus.test']);
  const b = pid(w, 'b@campus.test');
  w.db.seed(personPath(ORG, b), { ...(w.db.at(personPath(ORG, b)) as object), authUid: 'uid-b' });
  const { out } = await roster(w, ['a@campus.test'], {
    confirmRemovals: 1,
    confirmRemovalsAgain: true,
  });
  expect(out.stats.removed).toBe(1);
  expect(membership(w, 'b@campus.test').active).toBe(false);
  expect(membership(w, 'a@campus.test').active).toBe(true);
  expect(w.revoked).toEqual(['uid-b']);
  expect(w.db.at(removalPath(ORG, UNIT, TERM_ID, b))).toMatchObject({
    status: 'removed',
    personId: b,
  });
  expect(w.db.at(sourcePath(ORG, UNIT, TERM_ID, emailKey('b@campus.test')))).toBeUndefined();
  const entries = w.db
    .under(`orgs/${ORG}/audit/`)
    .map((p) => w.db.at(p) as { action: string; subjectIds?: string[] });
  expect(entries.find((e) => e.action === 'import.removed')?.subjectIds).toEqual([b]);
  const events = w.db
    .under(`orgs/${ORG}/domainEvents/`)
    .map((p) => w.db.at(p) as { type: string; payload: object });
  const notice = events.find((e) => e.type === 'import.workerRemoved');
  expect(notice?.payload).toEqual({ orgId: ORG, unitId: UNIT, termId: TERM_ID, personId: b });
});
it('takes only the worker role from a person who also holds another role, and the other role stays', async () => {
  const w = running();
  await roster(w, ['a@campus.test', 'b@campus.test']);
  const key = `${UNIT_PATH}/memberships/${pid(w, 'b@campus.test')}`;
  w.db.seed(key, { ...(w.db.at(key) as object), roles: ['worker', 'host'] });
  const { out } = await roster(w, ['a@campus.test'], {
    confirmRemovals: 1,
    confirmRemovalsAgain: true,
  });
  expect(out.stats).toMatchObject({ removed: 1, skipped: 0 });
  expect(membership(w, 'b@campus.test')).toMatchObject({ active: true, roles: ['host'] });
  expect(w.db.at(`orgs/${ORG}/people/${pid(w, 'b@campus.test')}`)).toMatchObject({
    status: 'active',
  });
});
it("leaves a person on another running term's roster alone, but not one whose other term is over", async () => {
  const w = running();
  w.db.seed(`orgs/${ORG}/terms/tnext`, {
    name: 'Summer',
    startsOn: '2027-06-01',
    endsOn: '2027-08-01',
  });
  w.db.seed(`orgs/${ORG}/terms/tpast`, {
    name: 'Fall',
    startsOn: '2026-08-20',
    endsOn: '2026-12-18',
  });
  await roster(w, ['a@campus.test', 'b@campus.test', 'c@campus.test']);
  for (const [term, who] of [
    ['tnext', 'b@campus.test'],
    ['tpast', 'c@campus.test'],
  ] as const)
    w.db.seed(sourcePath(ORG, UNIT, term, emailKey(who)), { emailLower: who });
  const { out } = await roster(w, ['a@campus.test'], {
    confirmRemovals: 2,
    confirmRemovalsAgain: true,
  });
  expect(out.stats).toMatchObject({ removed: 1, skipped: 1 });
  expect(membership(w, 'b@campus.test').active).toBe(true);
  expect(membership(w, 'c@campus.test').active).toBe(false);
});
it("another term's roster is never listed for removal", async () => {
  const w = running();
  await roster(w, ['a@campus.test', 'b@campus.test']);
  w.db.seed(`orgs/${ORG}/terms/tnext`, {
    name: 'Summer',
    startsOn: '2027-06-01',
    endsOn: '2027-08-01',
  });
  const ref = await startRoster(w, rowsOf(['z@campus.test']), {
    termId: 'tnext',
    term: { name: 'Summer', startsOn: '2027-06-01', endsOn: '2027-08-01' },
  });
  const job = must(w.db.at<JobDoc>(`${UNIT_PATH}/imports/${ref.importId}`));
  expect(job.removalKeys).toEqual([]);
});
it('asks for a second confirmation over 20 people, or over 10% of the roster', async () => {
  const w = running();
  await roster(w, emails(30));
  const preview = async (keep: number) => {
    const r = await startRoster(w, rowsOf(emails(keep)));
    return previewRemovals(w.admin, UNIT_PATH, r.importId, w.deps);
  };
  expect(await preview(27)).toMatchObject({ count: 3, needsSecondConfirmation: false });
  expect(await preview(26)).toMatchObject({ count: 4, needsSecondConfirmation: true });
  const big = running();
  await roster(big, emails(300));
  const r20 = await startRoster(big, rowsOf(emails(280)));
  expect(await previewRemovals(big.admin, UNIT_PATH, r20.importId, big.deps)).toMatchObject({
    count: 20,
    needsSecondConfirmation: false,
  });
  const r21 = await startRoster(big, rowsOf(emails(279)));
  expect(await previewRemovals(big.admin, UNIT_PATH, r21.importId, big.deps)).toMatchObject({
    count: 21,
    needsSecondConfirmation: true,
  });
  expect(
    await code(
      commitImport(
        big.admin,
        { unitPath: UNIT_PATH, importId: r21.importId, confirmRemovals: 21 },
        big.deps,
      ),
    ),
  ).toBe('SECOND_CONFIRMATION_REQUIRED');
});
it('a removal needs no confirmation when nobody is removed', async () => {
  const w = running();
  await roster(w, emails(3));
  const { out } = await roster(w, emails(3));
  expect(out.stats.removed).toBe(0);
});
