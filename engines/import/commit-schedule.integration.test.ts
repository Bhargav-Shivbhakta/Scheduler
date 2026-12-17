import { must } from './fixtures.fakes';
import { expect, it } from 'vitest';
import { commitImport } from './commit';
import { offeringIdOf } from './commit-course';
import {
  acceptAll,
  auditActions,
  crashAfter,
  lecture,
  startSchedule,
  TERM_ID,
  worldWithDirectory,
} from './flow.helpers.fakes';
import { hashId } from './paths';
import { ORG, UNIT, UNIT_PATH } from './testing.fakes';
import type { World } from './testing.fakes';
import type { JobDoc } from './types';

const commit = (w: World, importId: string, extra: Record<string, unknown> = {}) =>
  commitImport(w.admin, { unitPath: UNIT_PATH, importId, ...extra }, w.deps);
const code = async (p: Promise<unknown>): Promise<string> => {
  try {
    await p;
  } catch (e) {
    return (e as { code?: string }).code ?? (e as Error).message;
  }
  return 'none';
};
const offering = (w: World, nbr: string) =>
  w.db.at<Record<string, unknown>>(`${UNIT_PATH}/offerings/${offeringIdOf(TERM_ID, `c|${nbr}`)}`);
const rows = [
  lecture('1001'),
  lecture('1002', { 5: '0023456', 9: 'GMCS 400', 10: '64' }),
  lecture('1003', { 4: 'LAB', 5: '', 6: 'F', 9: 'LAB 1' }),
];

async function committed(w: World, data = rows) {
  const r = await startSchedule(w, data);
  expect(await acceptAll(w, r.importId)).toBe(0);
  return { r, out: await commit(w, r.importId) };
}

it('[R-IMP-002] writes nothing until the admin commits, and refuses while an issue is open', async () => {
  const w = worldWithDirectory();
  const r = await startSchedule(w, [lecture('1', { 5: '' })]);
  expect(w.db.under(`${UNIT_PATH}/offerings`)).toEqual([]);
  expect(await code(commit(w, r.importId))).toBe('OPEN_ISSUES');
  expect(w.db.under(`${UNIT_PATH}/offerings`)).toEqual([]);
});
it('writes offerings, rooms and host memberships (through Identity) on commit', async () => {
  const w = worldWithDirectory();
  const { out } = await committed(w);
  expect(out.status).toBe('committed');
  expect(out.stats).toMatchObject({ added: 3 + 2, changed: 0 });
  const a = must(offering(w, '1001'));
  expect(a).toMatchObject({
    orgId: ORG,
    unitId: UNIT,
    termId: TERM_ID,
    subject: 'CS',
    classNbr: '1001',
    mode: 'in_person',
    noEvents: false,
    enrollment: 40,
    updatedBy: 'system',
  });
  expect(a['pattern']).toEqual([
    { isoWeekday: 1, startMinute: 570, endMinute: 645 },
    { isoWeekday: 3, startMinute: 570, endMinute: 645 },
  ]);
  const email = must(w.db.at<{ pid: string }>(`orgs/${ORG}/emailIndex/prof.one@campus.test`));
  expect(a['hostIds']).toEqual([email.pid]);
  expect(w.db.at(`${UNIT_PATH}/memberships/${email.pid}`)).toMatchObject({
    roles: ['host'],
    active: true,
    orgId: ORG,
    personId: email.pid,
  });
  expect(w.db.at(`orgs/${ORG}/locations/${hashId('l', 'gmcs 333')}`)).toMatchObject({
    code: 'GMCS 333',
  });
});
it('[R-IMP-007] a lab is written with no events, a lecture is not', async () => {
  const w = worldWithDirectory();
  await committed(w);
  expect(offering(w, '1003')?.['noEvents']).toBe(true);
  expect(offering(w, '1001')?.['noEvents']).toBe(false);
  expect(offering(w, '1003')?.['hostIds']).toEqual([]);
});
it('[R-IMP-017] writes one audit entry on commit with counts and one import.committed event', async () => {
  const w = worldWithDirectory();
  const { r } = await committed(w);
  const entries = w.db
    .under(`orgs/${ORG}/audit/`)
    .map((p) => w.db.at(p) as Record<string, unknown>);
  const done = entries.filter((e) => e['action'] === 'import.committed');
  expect(done).toHaveLength(1);
  expect(done[0]).toMatchObject({
    actorId: 'admin1',
    categories: ['imports'],
    after: { kind: 'schedule', added: 5 },
  });
  const events = w.db
    .under(`orgs/${ORG}/domainEvents/`)
    .map((p) => w.db.at(p) as { type: string; payload: Record<string, unknown> });
  const ev = events.filter((e) => e.type === 'import.committed');
  expect(ev).toHaveLength(1);
  expect(ev[0]?.payload).toMatchObject({ importId: r.importId, kind: 'schedule', unitId: UNIT });
  expect(
    w.db.under(`orgs/${ORG}/domainEvents/`).filter((p) => p.endsWith(`imp-${r.importId}`)),
  ).toHaveLength(1);
});
it('[R-IMP-011] a faculty ID is nowhere in storage, audit, events or the job', async () => {
  const w = worldWithDirectory();
  await committed(w);
  const all = JSON.stringify([...w.db.docs.entries()]);
  for (const id of ['0012345', '0023456', '12345']) expect(all).not.toContain(id);
});
it('deletes the raw file and the staged rows after commit and records the destruction', async () => {
  const w = worldWithDirectory();
  const { r } = await committed(w);
  expect(w.files.files.size).toBe(0);
  expect(w.db.under(`${UNIT_PATH}/imports/${r.importId}/rows`)).toEqual([]);
  expect(w.db.at(`orgs/${ORG}/destructionRecords/${r.importId}-file`)).toMatchObject({
    reason: 'committed',
    importId: r.importId,
  });
  expect(JSON.stringify(w.db.at(`orgs/${ORG}/destructionRecords/${r.importId}-file`))).not.toMatch(
    /@|CS/,
  );
  expect((w.db.at<JobDoc>(`${UNIT_PATH}/imports/${r.importId}`) as JobDoc).fileRef).toBeNull();
});
it('[R-IMP-018] committing again changes nothing and returns the same result', async () => {
  const w = worldWithDirectory();
  const { r, out } = await committed(w);
  const snapshot = JSON.stringify([...w.db.docs.entries()]);
  expect(await commit(w, r.importId)).toEqual(out);
  expect(JSON.stringify([...w.db.docs.entries()])).toBe(snapshot);
});
it('[R-IMP-018] re-importing the same semester updates in place and duplicates nothing', async () => {
  const w = worldWithDirectory();
  await committed(w);
  const before = w.db.under(`${UNIT_PATH}/offerings`);
  const people = w.db.under(`orgs/${ORG}/people`);
  const { out } = await committed(w, [lecture('1001', { 10: '45' }), must(rows[1]), must(rows[2])]);
  expect(out.stats).toMatchObject({ added: 0, changed: 1, unchanged: 4 });
  expect(w.db.under(`${UNIT_PATH}/offerings`)).toEqual(before);
  expect(w.db.under(`orgs/${ORG}/people`)).toEqual(people);
  expect(offering(w, '1001')?.['enrollment']).toBe(45);
});
it('a re-import keeps an admin no-events choice and the host when the row has none', async () => {
  const w = worldWithDirectory();
  await committed(w);
  const id = offeringIdOf(TERM_ID, 'c|1001');
  const path = `${UNIT_PATH}/offerings/${id}`;
  w.db.seed(path, { ...(w.db.at(path) as object), noEvents: true });
  const r = await startSchedule(w, [lecture('1001', { 5: '' })]);
  await acceptAll(w, r.importId);
  await commit(w, r.importId);
  expect(offering(w, '1001')).toMatchObject({ noEvents: true });
  expect((offering(w, '1001')?.['hostIds'] as string[]).length).toBe(1);
});
it('[R-IMP-018] a crash between steps is finished by calling commit again, with no repeats', async () => {
  const clean = worldWithDirectory();
  await committed(clean);
  for (const crashAt of [1, 2, 3, 4, 6]) {
    const w = worldWithDirectory();
    const r = await startSchedule(w, rows);
    await acceptAll(w, r.importId);
    const flaky = crashAfter(w, crashAt);
    expect(await code(commit(flaky, r.importId))).toBe('CRASH');
    const out = await commit(w, r.importId);
    expect(out.status).toBe('committed');
    expect(w.db.under(`${UNIT_PATH}/offerings`)).toHaveLength(3);
    expect(auditActions(w).filter((a) => a === 'import.committed')).toHaveLength(1);
    expect(out.stats).toMatchObject({ added: 5 });
  }
});
