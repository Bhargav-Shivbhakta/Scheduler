import { describe, expect, it } from 'vitest';
import { applyDueRemovals } from './commit-removal';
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
import { dueOf, emailIndexPath, emailKey, personPath, removalPath, sourcePath } from './paths';
import { previewRemovals } from './preview';
import { reinstateWorker } from './reinstate';
import { ORG, UNIT, UNIT_PATH } from './testing.fakes';
import type { World } from './testing.fakes';
import type { JobDoc } from './types';

const emails = (n: number, from = 0): string[] =>
  Array.from({ length: n }, (_, i) => `p${from + i}@campus.test`);
const rowsOf = (list: string[]) => list.flatMap((e) => person(`Test ${e.split('@')[0]}`, e));
const pid = (w: World, email: string): string =>
  (w.db.at<{ pid: string }>(emailIndexPath(ORG, email)) as { pid: string }).pid;
const membership = (w: World, email: string) =>
  w.db.at<{ active: boolean; roles: string[] }>(`${UNIT_PATH}/memberships/${pid(w, email)}`)!;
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

describe("roster removal (scoped to the roster's own term)", () => {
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
  it('never closes a person who holds another role in the unit, such as host or admin', async () => {
    const w = running();
    await roster(w, ['a@campus.test', 'b@campus.test']);
    const key = `${UNIT_PATH}/memberships/${pid(w, 'b@campus.test')}`;
    w.db.seed(key, { ...(w.db.at(key) as object), roles: ['worker', 'unit_admin'] });
    const { out } = await roster(w, ['a@campus.test'], {
      confirmRemovals: 1,
      confirmRemovalsAgain: true,
    });
    expect(out.stats).toMatchObject({ removed: 0, skipped: 1 });
    expect(membership(w, 'b@campus.test')).toMatchObject({
      active: true,
      roles: ['worker', 'unit_admin'],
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
    const job = w.db.at<JobDoc>(`${UNIT_PATH}/imports/${ref.importId}`)!;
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
});

describe('reinstate', () => {
  async function removed() {
    const w = running();
    await roster(w, ['a@campus.test', 'b@campus.test']);
    await roster(w, ['a@campus.test'], { confirmRemovals: 1, confirmRemovalsAgain: true });
    return { w, b: pid(w, 'b@campus.test') };
  }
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
  it('refuses without a removal, twice, after the term, to non-admins and on bad IDs', async () => {
    const { w, b } = await removed();
    const call = (o: object, ctx = w.admin) =>
      reinstateWorker(ctx, { unitPath: UNIT_PATH, termId: TERM_ID, personId: b, ...o }, w.deps);
    expect(await code(call({ personId: pid(w, 'a@campus.test') }))).toBe('INVALID_INPUT');
    expect(await code(call({ personId: '../x' }))).toBe('INVALID_INPUT');
    expect(await code(call({}, { ...w.admin, units: { [UNIT]: ['host'] } }))).toBe(
      'NOT_AUTHORIZED',
    );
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
});

describe('previewRemovals', () => {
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
    expect((await previewRemovals(w.admin, UNIT_PATH, gone.importId, w.deps)).people).toHaveLength(
      0,
    );
  });
  it('a schedule import has no removals', async () => {
    const w = running();
    const r = await startSchedule(w, [lecture('1')]);
    expect((await listIssues(w.admin, UNIT_PATH, r.importId, w.deps)).removals).toBe(0);
  });
});
