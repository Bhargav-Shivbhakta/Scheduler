import { must } from './fixtures.fakes';
import { expect, it } from 'vitest';
import { applyDueRemovals } from './commit-removal';
import { commitImport } from './commit';
import { acceptAll, person, startRoster, TERM_ID, worldWithDirectory } from './flow.helpers.fakes';
import { dueOf, emailIndexPath, emailKey, removalPath, sourcePath } from './paths';
import { reinstateWorker } from './reinstate';
import { ORG, UNIT, UNIT_PATH } from './testing.fakes';
import type { World } from './testing.fakes';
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

async function removed() {
  const w = running();
  await roster(w, ['a@campus.test', 'b@campus.test']);
  await roster(w, ['a@campus.test'], { confirmRemovals: 1, confirmRemovalsAgain: true });
  return { w, b: pid(w, 'b@campus.test') };
}

it('refuses a roster that would remove more than 2 000 people or compare more than 5 000', async () => {
  const w = running();
  for (let i = 0; i < 2001; i++)
    w.db.seed(sourcePath(ORG, UNIT, TERM_ID, `k${i}`), { emailLower: `x${i}@campus.test` });
  expect(await code(startRoster(w, rowsOf(['a@campus.test'])))).toBe('TOO_MANY_REMOVALS');
  for (let i = 2001; i < 5002; i++)
    w.db.seed(sourcePath(ORG, UNIT, TERM_ID, `k${i}`), { emailLower: `x${i}@campus.test` });
  expect(await code(startRoster(w, rowsOf(['a@campus.test'])))).toBe('TOO_MANY_REMOVALS');
});
it('before the term starts, removal waits for the term start and then runs', async () => {
  const w = worldWithDirectory();
  w.db.now = new Date('2027-01-10T12:00:00.000Z');
  await roster(w, ['a@campus.test', 'b@campus.test']);
  const { out } = await roster(w, ['a@campus.test'], {
    confirmRemovals: 1,
    confirmRemovalsAgain: true,
  });
  expect(out.stats.removed).toBe(0);
  expect(membership(w, 'b@campus.test').active).toBe(true);
  expect(w.db.under(`${dueOf(ORG, UNIT)}/`)).toHaveLength(1);
  expect(await applyDueRemovals(w.admin, UNIT_PATH, TERM_ID, w.deps)).toBe(0);
  w.db.now = new Date('2027-01-20T12:00:00.000Z');
  expect(await applyDueRemovals(w.admin, UNIT_PATH, TERM_ID, w.deps)).toBe(1);
  expect(membership(w, 'b@campus.test').active).toBe(false);
  expect(w.db.under(`${dueOf(ORG, UNIT)}/`)).toEqual([]);
  expect(await applyDueRemovals(w.admin, UNIT_PATH, TERM_ID, w.deps)).toBe(0);
});
it('a person put back on the roster before the term starts is not removed later', async () => {
  const w = worldWithDirectory();
  w.db.now = new Date('2027-01-10T12:00:00.000Z');
  await roster(w, ['a@campus.test', 'b@campus.test']);
  await roster(w, ['a@campus.test'], { confirmRemovals: 1, confirmRemovalsAgain: true });
  await roster(w, ['a@campus.test', 'b@campus.test']);
  expect(w.db.under(`${dueOf(ORG, UNIT)}/`)).toEqual([]);
  w.db.now = new Date('2027-01-20T12:00:00.000Z');
  expect(await applyDueRemovals(w.admin, UNIT_PATH, TERM_ID, w.deps)).toBe(0);
  expect(membership(w, 'b@campus.test').active).toBe(true);
});
it('applyDueRemovals is for unit admins, with a real term and unit', async () => {
  const w = running();
  const host = { ...w.admin, units: { [UNIT]: ['host' as const] } };
  expect(await code(applyDueRemovals(host, UNIT_PATH, TERM_ID, w.deps))).toBe('NOT_AUTHORIZED');
  expect(await code(applyDueRemovals(w.admin, UNIT_PATH, '../x', w.deps))).toBe('INVALID_INPUT');
  expect(await applyDueRemovals(w.admin, UNIT_PATH, 'noterm', w.deps)).toBe(0);
});
it('handles a missing term, a missing source and a person with no account without failing the commit', async () => {
  const w = running();
  await roster(w, ['a@campus.test', 'b@campus.test', 'c@campus.test']);
  const r = await startRoster(w, rowsOf(['a@campus.test']));
  await acceptAll(w, r.importId);
  w.db.docs.delete(emailIndexPath(ORG, 'b@campus.test'));
  w.db.docs.delete(sourcePath(ORG, UNIT, TERM_ID, emailKey('c@campus.test')));
  const out = await commitImport(
    w.admin,
    { unitPath: UNIT_PATH, importId: r.importId, confirmRemovals: 2, confirmRemovalsAgain: true },
    w.deps,
  );
  expect(out.stats).toMatchObject({ removed: 0, skipped: 1 });
});
it('fails closed when the term record is missing at removal time', async () => {
  const w = running();
  await roster(w, ['a@campus.test', 'b@campus.test']);
  const r = await startRoster(w, rowsOf(['a@campus.test']));
  await acceptAll(w, r.importId);
  w.db.docs.delete(`orgs/${ORG}/terms/${TERM_ID}`);
  expect(
    await code(
      commitImport(
        w.admin,
        {
          unitPath: UNIT_PATH,
          importId: r.importId,
          confirmRemovals: 1,
          confirmRemovalsAgain: true,
        },
        w.deps,
      ),
    ),
  ).toBe('NOT_FOUND');
});
it('refuses a unit with more terms than it can check at removal time', async () => {
  const w = running();
  await roster(w, ['a@campus.test', 'b@campus.test']);
  const r = await startRoster(w, rowsOf(['a@campus.test']));
  await acceptAll(w, r.importId);
  for (let i = 0; i < 101; i++)
    w.db.seed(`orgs/${ORG}/terms/z${i}`, {
      name: 'T',
      startsOn: '2000-01-01',
      endsOn: '2000-01-02',
    });
  expect(
    await code(
      commitImport(
        w.admin,
        {
          unitPath: UNIT_PATH,
          importId: r.importId,
          confirmRemovals: 1,
          confirmRemovalsAgain: true,
        },
        w.deps,
      ),
    ),
  ).toBe('TERM_OVERLAP');
});

it('gives access back through Identity with the fixed reason roster_error, and does not restore slots', async () => {
  const { w, b } = await removed();
  const out = await reinstateWorker(
    w.admin,
    { unitPath: UNIT_PATH, termId: TERM_ID, personId: b },
    w.deps,
  );
  expect(out).toEqual({ slotsRestored: false });
  expect(membership(w, 'b@campus.test')).toMatchObject({ active: true, roles: ['worker'] });
  expect(w.db.at(removalPath(ORG, UNIT, TERM_ID, b))).toMatchObject({ status: 'reinstated' });
  expect(w.db.at(sourcePath(ORG, UNIT, TERM_ID, emailKey('b@campus.test')))).toBeDefined();
  const entries = w.db
    .under(`orgs/${ORG}/audit/`)
    .map((p) => w.db.at(p) as { action: string; reason?: string; subjectIds?: string[] });
  expect(entries.find((e) => e.action === 'import.reinstated')).toMatchObject({
    reason: 'roster_error',
    subjectIds: [b],
  });
  expect(
    w.db
      .under(`orgs/${ORG}/domainEvents/`)
      .some((p) => (w.db.at(p) as { type: string }).type === 'import.workerReinstated'),
  ).toBe(true);
});
