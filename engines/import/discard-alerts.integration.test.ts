import { expect, it } from 'vitest';
import { put } from './fixtures.fakes';
import { hostsFile, TERM, TERM_ID, worldWithDirectory } from './flow.helpers.fakes';
import { startImport } from './start';
import { ORG, UNIT, UNIT_PATH } from './testing.fakes';
import { discardUploads } from './uploads';

const code = async (p: Promise<unknown>): Promise<string> => {
  try {
    await p;
  } catch (e) {
    return (e as { code?: string }).code ?? 'ERR';
  }
  return 'none';
};
const records = (w: ReturnType<typeof worldWithDirectory>) =>
  w.db.under(`orgs/${ORG}/destructionRecords/`);

it('[R-IMP-027] a failed destruction-record write is alerted, never hides the error, and keeps the file for the next run', async () => {
  const w = worldWithDirectory();
  const fileRef = put(w.files, new Uint8Array([97, 0, 98]), 'up9');
  const hostsFileRef = hostsFile(w);
  const inner = w.deps.runtime;
  const runtime = {
    transact: <T>(fn: Parameters<typeof inner.transact<T>>[0]): Promise<T> =>
      inner.transact((s) => {
        const set = s.tx.set.bind(s.tx);
        s.tx.set = (path: string, data: object) => {
          if (path.includes('/destructionRecords/')) throw new Error('STORE_DOWN');
          set(path, data);
        };
        return fn(s);
      }),
  };
  const alerts: string[] = [];
  const deps = { ...w.deps, runtime, alert: (m: string) => alerts.push(m) };
  const input = {
    unitPath: UNIT_PATH,
    kind: 'schedule',
    fileRef,
    hostsFileRef,
    termId: TERM_ID,
    term: TERM,
  };
  expect(await code(startImport(w.admin, input, deps))).toBe('BAD_FILE');
  expect(w.files.files.size).toBe(2);
  expect(records(w)).toHaveLength(0);
  expect([...new Set(alerts)]).toEqual(['ALERT import destruction record failed; file kept']);
  const kept = [...w.files.files.keys()];
  await discardUploads(w.deps, { orgId: ORG, unitId: UNIT }, kept, 'error');
  expect(w.files.files.size).toBe(0);
  expect(records(w)).toHaveLength(2);
});
it('[R-IMP-027] a delete that fails is alerted and the file stays; with no alert wired nothing breaks', async () => {
  const w = worldWithDirectory();
  const ref = put(w.files, new Uint8Array([1]), 'up8');
  w.files.held.add(ref);
  const alerts: string[] = [];
  const where = { orgId: ORG, unitId: UNIT };
  await discardUploads({ ...w.deps, alert: (m) => alerts.push(m) }, where, [ref], 'lifecycle');
  expect(alerts).toEqual(['ALERT import file could not be deleted; it stays for the next run']);
  expect(w.files.files.size).toBe(1);
  await discardUploads(w.deps, where, [ref], 'lifecycle');
  expect(w.files.files.size).toBe(1);
});
