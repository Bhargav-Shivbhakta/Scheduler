import { describe, expect, it } from 'vitest';
import { commitImport } from './commit';
import { destroyFile } from './destroy';
import { applyFix } from './fix';
import { csvOf, SCHEDULE_HEADER, sched } from './fixtures.fakes';
import {
  acceptAll,
  lecture,
  person,
  start,
  startRoster,
  startSchedule,
  TERM_ID,
  worldWithDirectory,
} from './flow.helpers.fakes';
import { listIssues } from './issues';
import { offeringIdOf } from './commit-course';
import { analyzeBytes } from './run-analysis';
import { FakeDirectory, ORG, UNIT, UNIT_PATH, fakeIdentity } from './testing.fakes';
import type { CourseRow, JobDoc } from './types';
import * as paths from './paths';

const code = async (p: Promise<unknown>): Promise<string> => {
  try {
    await p;
  } catch (e) {
    return (e as { code?: string }).code ?? (e as Error).message;
  }
  return 'none';
};
const jobKey = (id: string) => `${UNIT_PATH}/imports/${id}`;
const ctxOf = (d: FakeDirectory) => ({ orgId: ORG, domains: ['campus.test'], directory: d });

describe('edge cases', () => {
  it('[R-IMP-004] notes that the header row moved', async () => {
    const d = new FakeDirectory();
    const out = await analyzeBytes(
      'schedule',
      csvOf([['Spring 27', ''], SCHEDULE_HEADER, lecture('1')]),
      {},
      ctxOf(d),
    );
    expect(out.refused === null && out.issues.some((i) => i.code === 'HEADER_ROW_MOVED')).toBe(
      true,
    );
  });
  it('[R-IMP-006] merges a pair when the ONLINE row comes first', async () => {
    const d = new FakeDirectory();
    const lab = (room: string) => lecture('', { 4: 'LAB', 9: room });
    const out = await analyzeBytes(
      'schedule',
      csvOf([SCHEDULE_HEADER, lab('ONLINE'), lab('GMCS 1')]),
      {},
      ctxOf(d),
    );
    const rows = out.refused === null ? (out.staged as CourseRow[]) : [];
    expect(rows.map((r) => r.skipped)).toEqual([true, false]);
  });
  it('reads short rows as empty cells (a ragged file)', async () => {
    const d = new FakeDirectory();
    const out = await analyzeBytes(
      'schedule',
      csvOf([SCHEDULE_HEADER, ['CS', '1', '9', '01', 'LEC']]),
      {},
      ctxOf(d),
    );
    expect(out.refused).toBeNull();
    const roster = await analyzeBytes(
      'roster',
      csvOf([
        ['Name', 'Email', 'Class Nbr', 'Notes'],
        ['A', 'a@campus.test'],
      ]),
      {},
      ctxOf(d),
    );
    expect(roster.refused).toBeNull();
  });
  it('writes an in-person lecture with no room and an ONLINE one with no location', async () => {
    const w = worldWithDirectory();
    const r = await startSchedule(w, [
      lecture('1', { 9: '' }),
      lecture('2', { 9: 'ONLINE', 10: '10' }),
    ]);
    await acceptAll(w, r.importId);
    await commitImport(w.admin, { unitPath: UNIT_PATH, importId: r.importId }, w.deps);
    expect(w.db.at(`${UNIT_PATH}/offerings/${offeringIdOf(TERM_ID, 'c|2')}`)).toMatchObject({
      locationId: null,
      mode: 'online',
    });
    expect(w.db.under(`orgs/${ORG}/locations/`)).toEqual([]);
  });
  it('leaves hostIds empty when the instructor account cannot be found', async () => {
    const w = worldWithDirectory();
    const r = await startSchedule(w, [lecture('1')]);
    await acceptAll(w, r.importId);
    const noop = () =>
      Promise.resolve({ value: { added: 0, changed: 0, unchanged: 0 }, audit: [], events: [] });
    await commitImport(
      w.admin,
      { unitPath: UNIT_PATH, importId: r.importId },
      { ...w.deps, identity: { ...fakeIdentity, deriveHosts: noop } },
    );
    expect(w.db.at(`${UNIT_PATH}/offerings/${offeringIdOf(TERM_ID, 'c|1')}`)?.['hostIds']).toEqual(
      [],
    );
  });
  it('skips a roster step whose people were all skipped', async () => {
    const w = worldWithDirectory();
    const r = await startRoster(w, person('A', 'bad'));
    const issue = (await listIssues(w.admin, UNIT_PATH, r.importId, w.deps)).issues.find(
      (i) => i.code === 'BAD_EMAIL',
    )!;
    await applyFix(
      w.admin,
      { unitPath: UNIT_PATH, importId: r.importId, issueId: issue.id, fix: { type: 'skip_row' } },
      w.deps,
    );
    const out = await commitImport(w.admin, { unitPath: UNIT_PATH, importId: r.importId }, w.deps);
    expect(out.stats).toMatchObject({ added: 0, skipped: 0 });
  });
  it('records identity audit entries that carry no before or after', async () => {
    const w = worldWithDirectory();
    const r = await startSchedule(w, [lecture('1')]);
    await acceptAll(w, r.importId);
    const odd = () =>
      Promise.resolve({
        value: { added: 0, changed: 0, unchanged: 0 },
        audit: [
          {
            actorId: 'admin1',
            action: 'x.y',
            target: UNIT_PATH,
            before: null,
            after: null,
            at: 'now',
          },
        ],
        events: [],
      });
    await commitImport(
      w.admin,
      { unitPath: UNIT_PATH, importId: r.importId },
      { ...w.deps, identity: { ...fakeIdentity, deriveHosts: odd } },
    );
    expect(
      w.db
        .under(`orgs/${ORG}/audit/`)
        .some((p) => (w.db.at(p) as { action: string }).action === 'x.y'),
    ).toBe(true);
  });
  it('a file deleted while the job disappears writes no record', async () => {
    const w = worldWithDirectory();
    const r = await startSchedule(w);
    w.files.onRemove = () => w.db.remove(jobKey(r.importId));
    await destroyFile(w.deps, ORG, UNIT, r.importId, 'abandoned');
    expect(w.db.under(`orgs/${ORG}/destructionRecords/`)).toEqual([]);
  });
  it('fix input is checked: a non-text value, a missing org domain list and a row that is gone', async () => {
    const w = worldWithDirectory();
    const r = await startSchedule(w, [
      lecture('1', { 5: '' }),
      lecture('2', { 9: 'ONLINE', 10: '90' }),
    ]);
    const issues = (await listIssues(w.admin, UNIT_PATH, r.importId, w.deps)).issues;
    const fix = (id: string, f: Record<string, unknown>) =>
      applyFix(w.admin, { unitPath: UNIT_PATH, importId: r.importId, issueId: id, fix: f }, w.deps);
    const large = issues.find((i) => i.code === 'LARGE_ONLINE')!;
    const none = issues.find((i) => i.code === 'NO_INSTRUCTOR')!;
    expect(await code(fix(large.id, { type: 'confirm_in_person', room: 5 }))).toBe('INVALID_INPUT');
    w.db.seed(`orgs/${ORG}`, { slug: 'test', agreementSignedAt: new Date() });
    expect(await code(fix(none.id, { type: 'assign_instructor', email: 'p@campus.test' }))).toBe(
      'INVALID_INPUT',
    );
    const job = w.db.at<JobDoc>(jobKey(r.importId)) as JobDoc;
    const ghost = { ...none, id: 'GHOST:9:-', at: 40, fixes: ['mark_no_events' as const] };
    w.db.seed(jobKey(r.importId), { ...job, issues: [...job.issues, ghost] });
    expect(await code(fix('GHOST:9:-', { type: 'mark_no_events' }))).toBe('INVALID_INPUT');
  });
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
    const issue = (await listIssues(w.admin, UNIT_PATH, r.importId, w.deps)).issues.find(
      (i) => i.code === 'MISSING_SECTION',
    )!;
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
});
