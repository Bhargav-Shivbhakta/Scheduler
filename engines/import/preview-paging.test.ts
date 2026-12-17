import { expect, it } from 'vitest';
import { commitImport } from './commit';
import { csvOf, put, SCHEDULE_HEADER } from './fixtures.fakes';
import {
  acceptAll,
  hostsFile,
  lecture,
  person,
  startRoster,
  TERM,
  TERM_ID,
  worldWithDirectory,
} from './flow.helpers.fakes';
import { previewHosts } from './hosts-preview';
import { previewRemovals } from './preview';
import { startImport } from './start';
import { UNIT_PATH } from './testing.fakes';

const code = async (p: Promise<unknown>): Promise<string> => {
  try {
    await p;
  } catch (e) {
    return (e as { code?: string }).code ?? 'ERR';
  }
  return 'none';
};

it('[R-IMP-013] the removal preview pages through every name, not only the first 100', async () => {
  const w = worldWithDirectory();
  w.db.now = new Date('2027-02-01T12:00:00.000Z');
  const mail = (i: number) => `p${i}@campus.test`;
  const all = Array.from({ length: 151 }, (_, i) => person(`Test ${i}`, mail(i))).flat();
  const first = await startRoster(w, all);
  await acceptAll(w, first.importId);
  await commitImport(w.admin, { unitPath: UNIT_PATH, importId: first.importId }, w.deps);
  const again = await startRoster(w, person('Test 0', mail(0)));
  const one = await previewRemovals(w.admin, UNIT_PATH, again.importId, w.deps);
  expect(one).toMatchObject({ count: 150, nextCursor: 100 });
  expect(one.people).toHaveLength(100);
  const two = await previewRemovals(w.admin, UNIT_PATH, again.importId, w.deps, one.nextCursor);
  expect(two.people).toHaveLength(50);
  expect(two.nextCursor).toBeNull();
  const ids = [...one.people, ...two.people].map((p) => p.personId);
  expect(new Set(ids).size).toBe(150);
  for (const bad of [-1, 1.5, '0', null])
    expect(await code(previewRemovals(w.admin, UNIT_PATH, again.importId, w.deps, bad))).toBe(
      'INVALID_INPUT',
    );
});

it('[R-IMP-011] the host preview pages through the staged rows and lists a name-only host', async () => {
  const w = worldWithDirectory();
  const header = [...SCHEDULE_HEADER, 'Instructor'];
  const rows = Array.from({ length: 1051 }, (_, i) => [...lecture(String(i + 1)), '']);
  rows.push([...lecture('5000', { 5: '' }), 'Dr Test']);
  const fileRef = put(w.files, csvOf([header, ...rows]), 'many');
  const input = {
    unitPath: UNIT_PATH,
    kind: 'schedule',
    fileRef,
    hostsFileRef: hostsFile(w),
    termId: TERM_ID,
    term: TERM,
  };
  const r = await startImport(w.admin, input, w.deps);
  const one = await previewHosts(w.admin, UNIT_PATH, r.importId, w.deps);
  expect(one.nextCursor).toBe(20);
  expect(one.hosts).toEqual([{ email: 'prof.one@campus.test', name: null, sections: 1000 }]);
  const two = await previewHosts(w.admin, UNIT_PATH, r.importId, w.deps, one.nextCursor);
  expect(two.nextCursor).toBeNull();
  expect(two.hosts).toEqual([
    { email: null, name: 'Dr Test', sections: 1 },
    { email: 'prof.one@campus.test', name: null, sections: 51 },
  ]);
  expect(await code(previewHosts(w.admin, UNIT_PATH, r.importId, w.deps, -3))).toBe(
    'INVALID_INPUT',
  );
});
it('[R-IMP-011] a roster has no hosts to preview', async () => {
  const w = worldWithDirectory();
  const r = await startRoster(w, person('A', 'a@campus.test'));
  expect(await previewHosts(w.admin, UNIT_PATH, r.importId, w.deps)).toEqual({
    hosts: [],
    nextCursor: null,
  });
});
