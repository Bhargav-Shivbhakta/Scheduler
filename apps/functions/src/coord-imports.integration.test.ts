import { expect, it } from 'vitest';
import { importsGet } from './coord-imports';
import { ADMIN, ORG, UNIT_PATH, asTrial, auditOf, coordWorld, failure } from './coord-world.fakes';
import type { ApiWorld } from './api-world.fakes';

const JOB = `${UNIT_PATH}/imports/j1`;
const get = (w: ApiWorld, path = JOB) => importsGet('tok', { jobPath: path }, w.rt);

function seedJob(w: ApiWorld, kind = 'roster') {
  w.store.seed(JOB, {
    orgId: ORG,
    unitId: 'u1',
    kind,
    status: 'committed',
    termId: 't1',
    term: { name: 'Spring 2027', startsOn: '2027-01-20', endsOn: '2027-05-14' },
    fileRef: 'orgs/o1/imports/u1/secretfile',
    mapping: { 'Student Name': 'name', 'Secret Header': 'email' },
    counts: { rows: 10, staged: 9, offerings: 0, merged: 0, people: 9, busyOnly: 0 },
    issues: [
      {
        id: 'MISSING:3:B',
        code: 'MISSING',
        severity: 'review',
        row: 3,
        at: 2,
        column: 'B',
        status: 'open',
        fixes: ['skip_row'],
        instructorName: 'Dr. Who',
      },
    ],
    removalKeys: ['k1'],
    commit: { next: 9, added: 9, changed: 0, unchanged: 0, removed: 0, skipped: 0, unmatched: 0 },
    refusal: null,
    createdAt: '2027-01-10T10:00:00.000Z',
    updatedBy: 'a1',
  });
  w.store.seed(`orgs/${ORG}/destructionRecords/j1-file`, {
    orgId: ORG,
    unitId: 'u1',
    importId: 'j1',
    kind: 'import_file',
    reason: 'committed',
    at: '2027-01-10T11:00:00.000Z',
  });
}

it('[R-API-034] imports.get: the job state, counts, issues and destruction record, and nothing else', async () => {
  const w = coordWorld();
  seedJob(w);
  const out = await get(w);
  expect(out).toEqual({
    importId: 'j1',
    kind: 'roster',
    status: 'committed',
    term: { name: 'Spring 2027', startsOn: '2027-01-20', endsOn: '2027-05-14' },
    counts: { rows: 10, staged: 9, offerings: 0, merged: 0, people: 9, busyOnly: 0 },
    commit: { next: 9, added: 9, changed: 0, unchanged: 0, removed: 0, skipped: 0, unmatched: 0 },
    issues: [
      {
        id: 'MISSING:3:B',
        code: 'MISSING',
        severity: 'review',
        row: 3,
        column: 'B',
        status: 'open',
        fixes: ['skip_row'],
      },
    ],
    refusal: null,
    createdAt: '2027-01-10T10:00:00.000Z',
    destruction: { at: '2027-01-10T11:00:00.000Z', reason: 'committed' },
  });
});

it('[R-API-034] imports.get: an enrollment job returns no staged row, no fileRef, no header text and no cell value', async () => {
  const w = coordWorld();
  seedJob(w, 'enrollment');
  w.store.seed(`${JOB}/rows/0`, [
    {
      n: 1,
      emailLower: 'ana@x.test',
      displayName: 'Ana',
      sections: [{ classNbr: '1234', section: '01' }],
    },
  ]);
  const text = JSON.stringify(await get(w));
  for (const secret of [
    'ana@x.test',
    'Ana',
    '1234',
    'secretfile',
    'Secret Header',
    'Student Name',
    'Dr. Who',
    '"at":2',
  ])
    expect(text).not.toContain(secret);
});

it('[R-API-037] imports.get: is NOT_AUTHORIZED in a trial org, and the refusal is audited', async () => {
  const w = coordWorld();
  seedJob(w);
  asTrial(w);
  expect((await failure(get(w))).code).toBe('NOT_AUTHORIZED');
  expect(auditOf(w).find((a) => a['action'] === 'read.denied')).toMatchObject({
    target: UNIT_PATH,
  });
});

it('[R-API-038] imports.get: only a unit admin of the job’s unit; a missing job, another unit and another org answer the same', async () => {
  const w = coordWorld();
  seedJob(w);
  w.ctx = { orgId: ORG, pid: 'h1', oa: false, units: { u1: ['host'] } };
  const host = await failure(get(w));
  w.ctx = ADMIN;
  const missing = await failure(get(w, `${UNIT_PATH}/imports/nope`));
  const otherUnit = await failure(get(w, `orgs/${ORG}/units/u2/imports/j1`));
  const otherOrg = await failure(get(w, 'orgs/o2/units/u1/imports/j1'));
  expect(host.code).toBe('NOT_AUTHORIZED');
  expect([missing, otherUnit, otherOrg]).toEqual([host, host, host]);
  expect((await failure(importsGet('tok', { jobPath: 'x' }, w.rt))).message).toBe(
    'The request is not valid.',
  );
});

it('[R-API-039] imports.get: a records-only session is refused', async () => {
  const w = coordWorld();
  seedJob(w);
  w.ctx = { orgId: ORG, pid: 'w1', oa: false, units: {}, recordsOnly: true };
  expect((await failure(get(w))).code).toBe('NOT_AUTHORIZED');
});

it('[R-API-035] imports.get: writes an ordinary audit read entry naming the job and no one', async () => {
  const w = coordWorld();
  seedJob(w);
  await get(w);
  const entry = auditOf(w).find((a) => a['action'] === 'imports.read');
  expect(entry).toMatchObject({ actorId: 'a1', target: JOB });
  expect(JSON.stringify(entry)).not.toContain('Ana');
});
