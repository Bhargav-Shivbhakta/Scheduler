import { describe, expect, it } from 'vitest';
import { csvOf, put, ROSTER_HEADER, SCHEDULE_HEADER } from './fixtures.fakes';
import {
  start,
  startRoster,
  startSchedule,
  lecture,
  person,
  TERM,
  TERM_ID,
  worldWithDirectory,
} from './flow.helpers.fakes';
import { startImport } from './start';
import { ORG, UNIT, UNIT_PATH, makeWorld } from './testing.fakes';
import type { JobDoc } from './types';

const job = (w: ReturnType<typeof makeWorld>, id: string) =>
  w.db.at<JobDoc>(`${UNIT_PATH}/imports/${id}`) as JobDoc;
const reject = async (p: Promise<unknown>): Promise<string> => {
  try {
    await p;
  } catch (e) {
    return (e as { code?: string }).code ?? 'ERR';
  }
  return 'none';
};

describe('startImport', () => {
  it('[R-IMP-002] stages the rows for review and makes nothing live', async () => {
    const w = worldWithDirectory();
    const r = await startSchedule(w);
    expect(r.status).toBe('review');
    expect(job(w, r.importId).status).toBe('review');
    expect(w.db.under(`${UNIT_PATH}/offerings`)).toEqual([]);
    expect(w.db.under(`${UNIT_PATH}/imports/${r.importId}/rows`)).toHaveLength(1);
    expect(w.db.at(`orgs/${ORG}/terms/${TERM_ID}`)).toMatchObject({ name: TERM.name, orgId: ORG });
    expect(w.files.files.size).toBe(1);
  });
  it('writes an audit entry with counts only when an import starts', async () => {
    const w = worldWithDirectory();
    await startSchedule(w);
    const entry = w.db
      .under(`orgs/${ORG}/audit/`)
      .map((p) => w.db.at(p) as Record<string, unknown>)[0];
    expect(entry?.['action']).toBe('import.started');
    expect(entry?.['after']).toMatchObject({ kind: 'schedule', rows: 1, staged: 1 });
  });
  it('[R-PRV-004] rejects a roster with a banned column whole, deletes the file at once and records only the category', async () => {
    const w = worldWithDirectory();
    const r = await start(w, 'roster', [
      [...ROSTER_HEADER, 'RedID'],
      [...(person('Test One', 'one@campus.test')[0] as string[]), '999'],
    ]);
    expect(r).toMatchObject({ status: 'refused', refusal: 'student_id', issues: 0 });
    expect(w.files.files.size).toBe(0);
    expect(w.files.removed).toHaveLength(1);
    expect(w.db.under(`${UNIT_PATH}/imports/${r.importId}/rows`)).toEqual([]);
    expect(job(w, r.importId)).toMatchObject({
      status: 'refused',
      refusal: 'student_id',
      fileRef: null,
    });
    expect(w.db.at(`orgs/${ORG}/destructionRecords/${r.importId}-file`)).toMatchObject({
      reason: 'refused',
      kind: 'import_file',
    });
    const everything = JSON.stringify([...w.db.docs.values()]);
    expect(everything).not.toContain('RedID');
    expect(everything).not.toContain('999');
    expect(everything).not.toContain('one@campus.test');
  });
  it('[R-PRV-004] rejects a schedule whose cells hold an immigration status', async () => {
    const w = worldWithDirectory();
    const r = await start(w, 'schedule', [
      [...SCHEDULE_HEADER, 'Note'],
      [...lecture('1'), 'F-1'],
    ]);
    expect(r.refusal).toBe('immigration');
  });
  it('refuses until the organization data agreement is recorded', async () => {
    const w = makeWorld({ agreement: false });
    expect(await reject(startSchedule(w))).toBe('AGREEMENT_REQUIRED');
    expect(w.db.under(`${UNIT_PATH}/imports`)).toEqual([]);
  });
  it('refuses when no email domain is allow-listed or one is malformed', async () => {
    expect(await reject(startSchedule(makeWorld({ domains: [] })))).toBe('DOMAINS_NOT_SET');
    expect(await reject(startSchedule(makeWorld({ domains: ['bad domain'] })))).toBe(
      'DOMAINS_NOT_SET',
    );
    expect(await reject(startSchedule(makeWorld({ domains: 'campus.test' })))).toBe(
      'DOMAINS_NOT_SET',
    );
  });
  it('is for unit admins only and fails closed on a bad request', async () => {
    const w = worldWithDirectory();
    const ref = put(w.files, csvOf([SCHEDULE_HEADER, lecture('1')]));
    const body = {
      unitPath: UNIT_PATH,
      kind: 'schedule',
      fileRef: ref,
      termId: TERM_ID,
      term: TERM,
    };
    const host = { ...w.admin, units: { [UNIT]: ['host' as const] } };
    expect(await reject(startImport(host, body, w.deps))).toBe('NOT_AUTHORIZED');
    for (const bad of [
      null,
      [],
      { ...body, extra: 1 },
      { ...body, kind: 'other' },
      { ...body, termId: '../x' },
      { ...body, mapping: { c: 'room' } },
      { ...body, mapping: { C: 'nope' } },
      { ...body, mapping: [] },
      { ...body, term: { name: '', startsOn: '2027-01-01', endsOn: '2027-02-01' } },
      { ...body, term: { name: 'T', startsOn: '2027-02-30', endsOn: '2027-03-01' } },
      { ...body, term: { name: 'T', startsOn: '2027-03-02', endsOn: '2027-03-01' } },
      { ...body, term: null },
    ])
      expect(await reject(startImport(w.admin, bad, w.deps))).toBe('INVALID_INPUT');
  });
  it('refuses a unit path that points below the unit', async () => {
    const w = worldWithDirectory();
    const ref = put(w.files, csvOf([SCHEDULE_HEADER, lecture('1')]));
    const body = {
      unitPath: `${UNIT_PATH}/imports/x`,
      kind: 'schedule',
      fileRef: ref,
      termId: TERM_ID,
      term: TERM,
    };
    expect(await reject(startImport(w.admin, body, w.deps))).toBe('INVALID_INPUT');
  });
  it('accepts only a file under this organization and unit prefix', async () => {
    const w = worldWithDirectory();
    const body = { unitPath: UNIT_PATH, kind: 'schedule', termId: TERM_ID, term: TERM };
    for (const fileRef of [
      'orgs/o2/imports/u1/f',
      `orgs/${ORG}/imports/u2/f`,
      `orgs/${ORG}/imports/${UNIT}/../x`,
      5,
    ])
      expect(await reject(startImport(w.admin, { ...body, fileRef }, w.deps))).toBe(
        'INVALID_INPUT',
      );
  });
  it('refuses a missing organization, an archived unit and an unset term', async () => {
    const w = worldWithDirectory();
    w.db.seed(UNIT_PATH, { name: 'Unit', status: 'archived' });
    expect(await reject(startSchedule(w))).toBe('INVALID_INPUT');
    const w2 = worldWithDirectory();
    const ref = put(w2.files, csvOf([SCHEDULE_HEADER, lecture('1')]));
    expect(
      await reject(
        startImport(
          w2.admin,
          { unitPath: UNIT_PATH, kind: 'schedule', fileRef: ref, termId: 'new' },
          w2.deps,
        ),
      ),
    ).toBe('INVALID_INPUT');
    const w3 = worldWithDirectory();
    w3.db.docs.delete(`orgs/${ORG}`);
    expect(await reject(startSchedule(w3))).toBe('INVALID_INPUT');
  });
  it('terms never overlap: a term sharing a day with another is refused', async () => {
    const w = worldWithDirectory();
    w.db.seed(`orgs/${ORG}/terms/old`, {
      name: 'Fall',
      startsOn: '2026-08-20',
      endsOn: '2027-01-20',
    });
    expect(await reject(startSchedule(w))).toBe('TERM_OVERLAP');
    w.db.seed(`orgs/${ORG}/terms/old`, {
      name: 'Fall',
      startsOn: '2026-08-20',
      endsOn: '2027-01-18',
    });
    expect((await startSchedule(w)).status).toBe('review');
  });
  it('refuses a term check against more than 100 terms (fail closed)', async () => {
    const w = worldWithDirectory();
    for (let i = 0; i < 101; i++)
      w.db.seed(`orgs/${ORG}/terms/x${i}`, {
        name: 'T',
        startsOn: '2000-01-01',
        endsOn: '2000-01-02',
      });
    expect(await reject(startSchedule(w))).toBe('TERM_OVERLAP');
  });
  it('uses the stored term when it exists and does not overlap-check it again', async () => {
    const w = worldWithDirectory();
    await startSchedule(w);
    expect((await startSchedule(w)).status).toBe('review');
    expect(job(w, (await startSchedule(w)).importId).term).toEqual(TERM);
  });
  it('a roster needs the unit default grading minutes, present and within the organization limit', async () => {
    const w = worldWithDirectory();
    for (const bad of [undefined, -1, 1.5, '600', 1201])
      expect(
        await reject(
          startRoster(w, person('A', 'a@campus.test'), { defaultGradingMinutesPerWeek: bad }),
        ),
      ).toBe('GRADING_DEFAULT_INVALID');
    w.db.docs.delete(`orgs/${ORG}/policy/current`);
    expect(await reject(startRoster(w, person('A', 'a@campus.test')))).toBe(
      'GRADING_DEFAULT_INVALID',
    );
    const ok = worldWithDirectory();
    expect((await startRoster(ok, person('A', 'a@campus.test'))).status).toBe('review');
    expect(
      job(ok, (await startRoster(ok, person('A', 'a@campus.test'))).importId)
        .defaultGradingMinutesPerWeek,
    ).toBe(600);
  });
  it('stages many rows across several transactions', async () => {
    const w = worldWithDirectory();
    const rows = Array.from(
      { length: 420 },
      (_, i) => person(`Test ${i}`, `p${i}@campus.test`)[0] as string[],
    );
    const before = w.db.commits.length;
    const r = await startRoster(w, rows);
    expect(r.counts.staged).toBe(420);
    expect(w.db.under(`${UNIT_PATH}/imports/${r.importId}/rows`)).toHaveLength(105);
    expect(w.db.commits.length - before).toBeGreaterThanOrEqual(3);
  });
});
