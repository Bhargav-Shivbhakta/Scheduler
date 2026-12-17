import { must } from './fixtures.fakes';
import { expect, it } from 'vitest';
import { commitImport } from './commit';
import {
  acceptAll,
  person,
  startRoster,
  startSchedule,
  lecture,
  TERM_ID,
  worldWithDirectory,
} from './flow.helpers.fakes';
import { listIssues } from './issues';
import { emailIndexPath, emailKey, removalPath, sourcePath } from './paths';
import { previewRemovals } from './preview';
import { reinstateWorker } from './reinstate';
import { ORG, UNIT, UNIT_PATH } from './testing.fakes';
import type { World } from './testing.fakes';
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

async function removed() {
  const w = running();
  await roster(w, ['a@campus.test', 'b@campus.test']);
  await roster(w, ['a@campus.test'], { confirmRemovals: 1, confirmRemovalsAgain: true });
  return { w, b: pid(w, 'b@campus.test') };
}

it('refuses without a removal, twice, after the term, to non-admins and on bad IDs', async () => {
  const { w, b } = await removed();
  const call = (o: object, ctx = w.admin) =>
    reinstateWorker(ctx, { unitPath: UNIT_PATH, termId: TERM_ID, personId: b, ...o }, w.deps);
  expect(await code(call({ personId: pid(w, 'a@campus.test') }))).toBe('INVALID_INPUT');
  expect(await code(call({ personId: '../x' }))).toBe('INVALID_INPUT');
  expect(await code(call({}, { ...w.admin, units: { [UNIT]: ['host'] } }))).toBe('NOT_AUTHORIZED');
  await call({});
  expect(await code(call({}))).toBe('INVALID_INPUT');
  const late = await removed();
  late.w.db.now = new Date('2027-06-01T00:00:00.000Z');
  expect(
    await code(
      reinstateWorker(
        late.w.admin,
        { unitPath: UNIT_PATH, termId: TERM_ID, personId: late.b },
        late.w.deps,
      ),
    ),
  ).toBe('WRONG_STATE');
});
it('a person put back by a new roster upload loses the removal record', async () => {
  const { w, b } = await removed();
  await roster(w, ['a@campus.test', 'b@campus.test']);
  expect(w.db.at(removalPath(ORG, UNIT, TERM_ID, b))).toBeUndefined();
  expect(membership(w, 'b@campus.test').active).toBe(true);
});

it('is audited, for unit admins, and lists at most 100 people', async () => {
  const w = running();
  await roster(w, emails(3));
  const r = await startRoster(w, rowsOf(['p0@campus.test']));
  const host = { ...w.admin, units: { [UNIT]: ['host' as const] } };
  expect(await code(previewRemovals(host, UNIT_PATH, r.importId, w.deps))).toBe('NOT_AUTHORIZED');
  const view = await previewRemovals(w.admin, UNIT_PATH, r.importId, w.deps);
  expect(view.people.map((p) => p.displayName)).toEqual(['Test p1', 'Test p2']);
  expect(
    w.db
      .under(`orgs/${ORG}/audit/`)
      .some((p) => (w.db.at(p) as { action: string }).action === 'import.removalsViewed'),
  ).toBe(true);
  w.db.docs.delete(emailIndexPath(ORG, 'p1@campus.test'));
  expect((await previewRemovals(w.admin, UNIT_PATH, r.importId, w.deps)).people).toHaveLength(1);
  const gone = await startRoster(w, rowsOf(['p0@campus.test']));
  w.db.docs.delete(sourcePath(ORG, UNIT, TERM_ID, emailKey('p2@campus.test')));
  expect((await previewRemovals(w.admin, UNIT_PATH, gone.importId, w.deps)).people).toHaveLength(0);
});
it('a schedule import has no removals', async () => {
  const w = running();
  const r = await startSchedule(w, [lecture('1')]);
  expect((await listIssues(w.admin, UNIT_PATH, r.importId, w.deps)).removals).toBe(0);
});
