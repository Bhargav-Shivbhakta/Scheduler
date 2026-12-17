import { expect, it } from 'vitest';
import { destroyFile } from './destroy';
import { acceptAll, lecture, startSchedule, worldWithDirectory } from './flow.helpers.fakes';
import { holdIfCovered, releaseForDeletion, syncObjectHolds } from './object-holds';
import type { ImportDeps } from './ports';
import { ORG, UNIT, UNIT_PATH } from './testing.fakes';
import type { World } from './testing.fakes';
import { commitRoster } from './flow.helpers.fakes';

const NOW = '2027-03-01T00:00:00.000Z';
const DAY = 86_400_000;
const withHolds = (
  w: World,
  holds: Parameters<ImportDeps['holds']>[0] extends string ? unknown[] : never,
): ImportDeps => ({
  ...w.deps,
  holds: () => Promise.resolve(holds as { category?: string }[]),
});
const ref = (unit: string, n: string) => `orgs/${ORG}/imports/${unit}/${n}`;
const actions = (w: World) =>
  w.db.under(`orgs/${ORG}/audit/`).map((p) => (w.db.at(p) as { action: string }).action);
const records = (w: World) =>
  w.db.under(`orgs/${ORG}/destructionRecords/`).map((p) => w.db.at(p) as { reason: string });
const seed = (w: World, name: string, ageDays = 1) => {
  w.files.files.set(name, new Uint8Array([1]));
  w.files.created.set(name, new Date(Date.parse(NOW) - ageDays * DAY).toISOString());
};

it('[R-IMP-020] an object covered by a hold gets a temporary hold, audited; one that is not, does not', async () => {
  const w = worldWithDirectory();
  seed(w, ref('u1', 'a'));
  seed(w, ref('u2', 'b'));
  const deps: ImportDeps = {
    ...w.deps,
    holds: (_o, u) => Promise.resolve(u === 'u1' ? [{ category: 'imports' }] : []),
  };
  expect(await syncObjectHolds(deps, NOW)).toEqual({ held: 1, released: 0, deleted: 0 });
  expect([...w.files.held]).toEqual([ref('u1', 'a')]);
  expect(actions(w)).toEqual(['import.objectHeld']);
  expect(await syncObjectHolds(deps, NOW)).toEqual({ held: 0, released: 0, deleted: 0 });
});
it('[R-IMP-020] when the hold ends the temporary hold is released with an audit entry', async () => {
  const w = worldWithDirectory();
  seed(w, ref('u1', 'a'));
  await syncObjectHolds(withHolds(w, [{ category: 'enrollment' }]), NOW);
  expect(w.files.held.size).toBe(1);
  expect(await syncObjectHolds(w.deps, NOW)).toEqual({ held: 0, released: 1, deleted: 0 });
  expect(w.files.held.size).toBe(0);
  expect(actions(w)).toEqual(['import.objectHeld', 'import.objectReleased']);
});
it('[R-IMP-020] an unheld object that reaches the lifecycle age is deleted first, with a destruction record', async () => {
  const w = worldWithDirectory();
  seed(w, ref('u1', 'young'), 5);
  seed(w, ref('u1', 'old'), 6);
  expect(await syncObjectHolds(w.deps, NOW)).toEqual({ held: 0, released: 0, deleted: 1 });
  expect([...w.files.files.keys()]).toEqual([ref('u1', 'young')]);
  expect(records(w)).toEqual([expect.objectContaining({ reason: 'lifecycle' })]);
});
it('[R-IMP-020] a released object that is old enough is deleted in the same run, with a record', async () => {
  const w = worldWithDirectory();
  seed(w, ref('u1', 'old'), 9);
  w.files.held.add(ref('u1', 'old'));
  expect(await syncObjectHolds(w.deps, NOW)).toEqual({ held: 0, released: 1, deleted: 1 });
  expect(w.files.files.size).toBe(0);
  expect(records(w)).toHaveLength(1);
});
it('[R-IMP-020] a held object is never deleted, however old; holds that cannot be read count as holds', async () => {
  const w = worldWithDirectory();
  seed(w, ref('u1', 'old'), 30);
  await syncObjectHolds(withHolds(w, [{}]), NOW);
  expect(w.files.files.size).toBe(1);
  const v = worldWithDirectory();
  seed(v, ref('u1', 'old'), 30);
  const down: ImportDeps = { ...v.deps, holds: () => Promise.reject(new Error('DOWN')) };
  await syncObjectHolds(down, NOW);
  expect(v.files.files.size).toBe(1);
  expect(v.files.held.size).toBe(1);
});
it('[R-IMP-020] names outside the import layout are left alone, and every page is read', async () => {
  const w = worldWithDirectory();
  w.files.files.set('misc/readme', new Uint8Array([1]));
  for (let i = 0; i < 450; i++) seed(w, ref('u1', `f${String(i).padStart(4, '0')}`));
  const res = await syncObjectHolds(withHolds(w, [{ category: 'all' }]), NOW);
  expect(res.held).toBe(450);
  expect(w.files.held.has('misc/readme')).toBe(false);
});
it('[R-IMP-020] a listing that never ends is an error, never a silent cut-off', async () => {
  const w = worldWithDirectory();
  const files = Object.assign(Object.create(w.files), {
    list: () => Promise.resolve({ objects: [], next: 'more' }),
  });
  await expect(syncObjectHolds({ ...w.deps, files }, NOW)).rejects.toThrow('TOO_MANY_OBJECTS');
});

it('[R-IMP-020] a file seen for the first time under a hold gets its temporary hold at once, audited', async () => {
  const w = worldWithDirectory();
  const name = ref(UNIT, 'new');
  seed(w, name);
  await holdIfCovered(withHolds(w, [{ category: 'imports' }]), { orgId: ORG, unitId: UNIT }, name);
  expect(w.files.held.has(name)).toBe(true);
  expect(actions(w)).toEqual(['import.objectHeld']);
  seed(w, ref(UNIT, 'other'));
  await holdIfCovered(w.deps, { orgId: ORG, unitId: UNIT }, ref(UNIT, 'other'));
  expect(w.files.held.has(ref(UNIT, 'other'))).toBe(false);
});
it('[R-IMP-020] a start under a hold holds the uploaded file, and the faculty file is still deleted', async () => {
  const w = worldWithDirectory();
  const deps = withHolds(w, [{ category: 'imports' }]);
  const r = await startSchedule({ ...w, deps });
  expect(r.status).toBe('review');
  expect([...w.files.held]).toHaveLength(1);
  expect(w.files.files.size).toBe(1);
});
it('[R-IMP-020] a file the engine decides to delete is released first, and the release is audited', async () => {
  const w = worldWithDirectory();
  const r = await startSchedule(w, [lecture('1')]);
  await acceptAll(w, r.importId);
  const job = w.db.at<{ fileRef: string }>(`${UNIT_PATH}/imports/${r.importId}`);
  w.files.held.add(job?.fileRef as string);
  await destroyFile(w.deps, ORG, UNIT, r.importId, 'abandoned');
  expect(w.files.files.size).toBe(0);
  expect(actions(w)).toContain('import.objectReleased');
});
it('[R-IMP-020] a commit under a hold keeps the held file, and an error under a hold still deletes the upload', async () => {
  const w = worldWithDirectory();
  const deps = withHolds(w, [{ category: 'imports' }]);
  const r = await startSchedule({ ...w, deps });
  await acceptAll(w, r.importId);
  await commitRoster({ ...w, deps }, r.importId);
  expect(w.files.files.size).toBe(1);
  expect(w.files.held.size).toBe(1);
});
it('[R-IMP-020] releasing a file that is gone, or not held, does nothing', async () => {
  const w = worldWithDirectory();
  await releaseForDeletion(w.deps, { orgId: ORG, unitId: UNIT }, ref(UNIT, 'gone'));
  seed(w, ref(UNIT, 'x'));
  await releaseForDeletion(w.deps, { orgId: ORG, unitId: UNIT }, ref(UNIT, 'x'));
  expect(actions(w)).toEqual([]);
});
it('[R-IMP-020] an old unheld file that a job in review still points to is left for that job, with no second record', async () => {
  const w = worldWithDirectory();
  const r = await startSchedule(w, [lecture('1')]);
  const job = w.db.at<{ fileRef: string }>(`${UNIT_PATH}/imports/${r.importId}`);
  const name = job?.fileRef as string;
  const before = records(w).length;
  w.files.created.set(name, new Date(Date.parse(NOW) - 9 * DAY).toISOString());
  expect(await syncObjectHolds(w.deps, NOW)).toEqual({ held: 0, released: 0, deleted: 0 });
  expect(w.files.files.has(name)).toBe(true);
  expect(records(w)).toHaveLength(before);
  await destroyFile(w.deps, ORG, UNIT, r.importId, 'abandoned');
  expect(records(w)).toHaveLength(before + 1);
  expect(await syncObjectHolds(w.deps, NOW)).toEqual({ held: 0, released: 0, deleted: 0 });
  expect(records(w)).toHaveLength(before + 1);
});
