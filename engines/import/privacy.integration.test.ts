import { expect, it } from 'vitest';
import { ROSTER_HEADER, SCHEDULE_HEADER, put, xlsxOf } from './fixtures.fakes';
import {
  acceptAll,
  lecture,
  person,
  section,
  start,
  startRoster,
  startSchedule,
  worldWithDirectory,
  commitRoster,
} from './flow.helpers.fakes';
import { startImport } from './start';
import { ORG, UNIT, UNIT_PATH } from './testing.fakes';
import type { World } from './testing.fakes';

async function commit(w: World, importId: string): Promise<void> {
  await acceptAll(w, importId);
  await commitRoster(w, importId);
}

it('[R-IMP-012] a file with a student column is refused whole and deleted, and no student value reaches any document', async () => {
  const w = worldWithDirectory();
  const header = [...ROSTER_HEADER, 'Student ID', 'GPA'];
  const rows = [[...(person('Test One', 'one@campus.test')[0] as string[]), 'S-48151623', '3.9']];
  const r = await start(w, 'roster', [header, ...rows]);
  expect(r).toMatchObject({ status: 'refused', refusal: 'student_id' });
  expect(w.files.files.size).toBe(0);
  const all = JSON.stringify([...w.db.docs.values()]);
  for (const text of ['S-48151623', '3.9', 'Student ID', 'GPA', 'one@campus.test'])
    expect(all).not.toContain(text);
  expect(w.db.under(`${UNIT_PATH}/offerings`)).toEqual([]);
});

it('[R-IMP-012] a committed schedule stores head counts and no student data', async () => {
  const w = worldWithDirectory();
  const r = await startSchedule(w, [lecture('1001', { 10: '45' })]);
  await commit(w, r.importId);
  const offering = w.db.under(`${UNIT_PATH}/offerings/`).map((p) => w.db.at(p));
  expect(offering[0]).toMatchObject({ enrollment: 45 });
  expect(JSON.stringify(offering)).not.toMatch(/student|grade|gpa/i);
});

it('[R-IMP-019] every written record is under its organization, and unit records are under the unit or name it', async () => {
  const w = worldWithDirectory();
  const s = await startSchedule(w, [lecture('1001')]);
  await commit(w, s.importId);
  const r = await startRoster(w, person('Test One', 'one@campus.test', [section('1001')]));
  await commit(w, r.importId);
  const unitScoped = ['offerings', 'imports', 'rosterSources', 'removals', 'removalsDue'];
  for (const [path, data] of w.db.docs) {
    if (path === 'system/platformOwners') continue; // the owner list the fake runtime seeds
    expect(path.startsWith(`orgs/${ORG}`), path).toBe(true);
    const d = data as Record<string, unknown>;
    if ('unitId' in d) expect(d['unitId'], path).toBe(UNIT);
    if (unitScoped.some((k) => path.includes(`/${k}/`)))
      expect(path, path).toContain(`/units/${UNIT}/`);
    if (path.includes('/enrollments/')) expect(d['unitId'], path).toBe(UNIT);
  }
  expect(w.db.under(`orgs/${ORG}/people/`).some((p) => p.includes('/enrollments/'))).toBe(true);
});

const startFile = (w: World, bytes: Uint8Array) =>
  startImport(
    w.admin,
    {
      unitPath: UNIT_PATH,
      kind: 'schedule',
      fileRef: put(w.files, bytes, 'big'),
      termId: 't2027s',
      term: { name: 'Spring 2027', startsOn: '2027-01-19', endsOn: '2027-05-14' },
    },
    w.deps,
  );

it('[R-IMP-014] a workbook formula is never evaluated: its cell reaches review empty, and the file stays private', async () => {
  const w = worldWithDirectory();
  const rows = [SCHEDULE_HEADER, lecture('1001')];
  const r = await startFile(w, xlsxOf(rows, { formulas: ['1,0'] }));
  expect(r.status).toBe('review');
  const staged = JSON.stringify(
    w.db.under(`${UNIT_PATH}/imports/${r.importId}/rows`).map((p) => w.db.at(p)),
  );
  expect(staged).not.toContain('"subject":"CS"');
  expect([...w.files.files.keys()].every((k) => k.startsWith(`orgs/${ORG}/imports/`))).toBe(true);
});

it('[R-IMP-014] a file over 5 MB is refused with a plain error and stored nowhere', async () => {
  const w = worldWithDirectory();
  await expect(startFile(w, new Uint8Array(5 * 1024 * 1024 + 1))).rejects.toMatchObject({
    code: 'FILE_TOO_LARGE',
  });
  expect(w.db.under(`${UNIT_PATH}/imports`)).toEqual([]);
});
