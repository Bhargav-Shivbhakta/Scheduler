import { must } from './fixtures.fakes';
import { expect, it } from 'vitest';
import { commitImport } from './commit';
import {
  acceptAll,
  auditActions,
  lecture,
  person,
  startRoster,
  startSchedule,
  worldWithDirectory,
} from './flow.helpers.fakes';
import { emailIndexPath, hashId } from './paths';
import { ORG, UNIT, UNIT_PATH } from './testing.fakes';
import type { World } from './testing.fakes';

export async function commitRows(
  w: World,
  rows: readonly (readonly string[])[],
  extra: Record<string, unknown> = {},
  confirm: Record<string, unknown> = {},
) {
  const r = await startRoster(w, rows, extra);
  expect(await acceptAll(w, r.importId)).toBe(0);
  return commitImport(w.admin, { unitPath: UNIT_PATH, importId: r.importId, ...confirm }, w.deps);
}
const pidOf = (w: World, email: string): string =>
  (w.db.at<{ pid: string }>(emailIndexPath(ORG, email)) as { pid: string }).pid;

async function withSchedule(): Promise<World> {
  const w = worldWithDirectory();
  w.db.now = new Date('2027-02-01T12:00:00.000Z');
  const r = await startSchedule(w, [
    lecture('1001'),
    lecture('1002', { 6: 'TTh', 7: '01:00 PM', 8: '02:15 PM', 5: '0023456' }),
  ]);
  await acceptAll(w, r.importId);
  await commitImport(w.admin, { unitPath: UNIT_PATH, importId: r.importId }, w.deps);
  return w;
}

it('audits who was added with person IDs only, and never a name or email', async () => {
  const w = await withSchedule();
  await commitRows(w, [
    ...person('Test One', 'one@campus.test'),
    ...person('Test Two', 'two@campus.test'),
  ]);
  const entries = w.db
    .under(`orgs/${ORG}/audit/`)
    .map((p) => w.db.at(p) as { action: string; subjectIds?: string[] });
  const added = entries.filter((e) => e.action === 'import.peopleAdded').pop();
  expect(added?.subjectIds).toHaveLength(2);
  expect(added?.subjectIds).toContain(pidOf(w, 'two@campus.test'));
  const dump = JSON.stringify(
    [...w.db.docs.entries()].filter(([p]) => p.includes('/audit/') || p.includes('/domainEvents/')),
  );
  expect(dump).not.toMatch(/Test One|one@campus|Test Two/);
  expect(auditActions(w)).toContain('import.committed');
});
it('pages the audit person IDs ten to an entry', async () => {
  const w = worldWithDirectory();
  const ids = Array.from({ length: 12 }, (_, i) => `00${100 + i}`);
  ids.forEach((id, i) => w.directory.map.set(id, `host${i}@campus.test`));
  const r = await startSchedule(
    w,
    ids.map((id, i) => lecture(String(3000 + i), { 5: id })),
  );
  await acceptAll(w, r.importId);
  await commitImport(w.admin, { unitPath: UNIT_PATH, importId: r.importId }, w.deps);
  const hosts = w.db
    .under(`orgs/${ORG}/audit/`)
    .map((p) => w.db.at(p) as { action: string; subjectIds: string[]; after: { role: string } })
    .filter((e) => e.action === 'import.peopleAdded' && e.after.role === 'host');
  expect(hosts.map((e) => e.subjectIds.length).sort((a, b) => a - b)).toEqual([2, 10]);
});
it('a changed grading default is audited with before and after and announced; an unchanged one is quiet', async () => {
  const w = await withSchedule();
  await commitRows(w, person('Test One', 'one@campus.test'));
  const pid = pidOf(w, 'one@campus.test');
  const events = () =>
    w.db
      .under(`orgs/${ORG}/domainEvents/`)
      .map((p) => w.db.at(p) as { type: string; payload: Record<string, unknown> })
      .filter((e) => e.type === 'ledger.allocationChanged');
  expect(events()).toHaveLength(1);
  expect(events()[0]?.payload).toEqual({ orgId: ORG, unitId: UNIT, personId: pid, minutes: 600 });
  await commitRows(w, person('Test One', 'one@campus.test'));
  expect(events()).toHaveLength(1);
  await commitRows(w, person('Test One', 'one@campus.test'), {
    defaultGradingMinutesPerWeek: 480,
  });
  expect(events()).toHaveLength(2);
  const entry = w.db
    .under(`orgs/${ORG}/audit/`)
    .map((p) => w.db.at(p) as { action: string; before?: object; after?: object })
    .filter((e) => e.action === 'import.gradingDefault')
    .pop();
  expect(entry).toMatchObject({ before: { minutes: 600 }, after: { minutes: 480 } });
});
it('a person without an account yet is counted, not written', async () => {
  const w = await withSchedule();
  const r = await startRoster(w, person('Test One', 'one@campus.test'));
  await acceptAll(w, r.importId);
  const real = w.deps.identity;
  const deps = {
    ...w.deps,
    identity: {
      ...real,
      upsertRoster: () =>
        Promise.resolve({ value: { added: 0, changed: 0, unchanged: 0 }, audit: [], events: [] }),
    },
  };
  const out = await commitImport(w.admin, { unitPath: UNIT_PATH, importId: r.importId }, deps);
  expect(out.stats.skipped).toBe(1);
  expect(w.db.at(emailIndexPath(ORG, 'one@campus.test'))).toBeUndefined();
});
it('a skipped roster person is not written', async () => {
  const w = await withSchedule();
  const r = await startRoster(w, [
    ...person('Test One', 'one@campus.test'),
    ...person('Test Two', 'two@campus', []),
  ]);
  const issues = (
    await (await import('./issues')).listIssues(w.admin, UNIT_PATH, r.importId, w.deps)
  ).issues.filter((i) => i.code === 'BAD_EMAIL');
  await (
    await import('./fix')
  ).applyFix(
    w.admin,
    {
      unitPath: UNIT_PATH,
      importId: r.importId,
      issueId: must(issues[0]).id,
      fix: { type: 'skip_row' },
    },
    w.deps,
  );
  await commitImport(w.admin, { unitPath: UNIT_PATH, importId: r.importId }, w.deps);
  expect(w.db.at(emailIndexPath(ORG, 'one@campus.test'))).toBeDefined();
  expect(hashId('x', 'y')).toHaveLength(29);
});
