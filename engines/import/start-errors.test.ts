import { expect, it } from 'vitest';
import { csvOf, put, SCHEDULE_HEADER, xlsxOf } from './fixtures.fakes';
import { hostsFile, lecture, TERM, TERM_ID, worldWithDirectory } from './flow.helpers.fakes';
import { MAX_ISSUES, MAX_ROWS } from './limits';
import { startImport } from './start';
import { ORG, UNIT, UNIT_PATH } from './testing.fakes';
import type { World } from './testing.fakes';

const code = async (p: Promise<unknown>): Promise<string> => {
  try {
    await p;
  } catch (e) {
    return (e as { code?: string }).code ?? 'ERR';
  }
  return 'none';
};
const records = (w: World) => w.db.under(`orgs/${ORG}/destructionRecords/`);

/** Starts a schedule import with the given file and a faculty file, then checks both are gone. */
async function failsAndCleans(w: World, bytes: Uint8Array, expected: string, extra = {}) {
  const fileRef = put(w.files, bytes, 'up1');
  const hostsFileRef = hostsFile(w);
  const input = {
    unitPath: UNIT_PATH,
    kind: 'schedule',
    fileRef,
    hostsFileRef,
    termId: TERM_ID,
    term: TERM,
    ...extra,
  };
  expect(await code(startImport(w.admin, input, w.deps))).toBe(expected);
  expect(w.files.files.size).toBe(0);
  expect(w.files.removed).toEqual(expect.arrayContaining([fileRef, hostsFileRef]));
  expect(records(w)).toHaveLength(2);
  const dump = JSON.stringify(records(w).map((p) => w.db.at(p)));
  expect(dump).toMatch(/"reason":"(error|matched)"/);
}
const good = () => csvOf([SCHEDULE_HEADER, lecture('1')]);

it('[R-IMP-014] AGREEMENT_REQUIRED deletes the uploads and writes destruction records', async () => {
  const w = worldWithDirectory();
  w.db.seed(`orgs/${ORG}`, { slug: 'test', allowedEmailDomains: ['campus.test'] });
  await failsAndCleans(w, good(), 'AGREEMENT_REQUIRED');
});
it('[R-IMP-014] DOMAINS_NOT_SET deletes the uploads', async () => {
  const w = worldWithDirectory();
  w.db.seed(`orgs/${ORG}`, {
    slug: 'test',
    agreementSignedAt: new Date(),
    allowedEmailDomains: [],
  });
  await failsAndCleans(w, good(), 'DOMAINS_NOT_SET');
});
it('[R-IMP-014] TERM_OVERLAP deletes the uploads', async () => {
  const w = worldWithDirectory();
  w.db.seed(`orgs/${ORG}/terms/old`, { name: 'F', startsOn: '2026-08-20', endsOn: '2027-01-20' });
  await failsAndCleans(w, good(), 'TERM_OVERLAP');
});
it('[R-IMP-014] BAD_FILE deletes the uploads', async () => {
  await failsAndCleans(worldWithDirectory(), new Uint8Array([97, 0, 98]), 'BAD_FILE');
});
it('[R-IMP-014] TOO_MANY_ROWS deletes the uploads', async () => {
  const rows = 'subject,catalog\n' + 'a,b\n'.repeat(MAX_ROWS + 1);
  await failsAndCleans(worldWithDirectory(), new TextEncoder().encode(rows), 'TOO_MANY_ROWS');
});
it('[R-IMP-014] FILE_TOO_LARGE deletes the uploads', async () => {
  await failsAndCleans(worldWithDirectory(), new Uint8Array(5 * 1024 * 1024 + 1), 'FILE_TOO_LARGE');
});
it('[R-IMP-014] a workbook that is too large once unzipped is refused and deleted', async () => {
  const bomb = xlsxOf([SCHEDULE_HEADER], {
    extraParts: { 'xl/big.xml': 'a'.repeat(51 * 2 ** 20) },
  });
  await failsAndCleans(worldWithDirectory(), bomb, 'FILE_TOO_LARGE');
}, 60_000);
it('[R-IMP-014] a zip that is not a workbook is refused and deleted', async () => {
  await failsAndCleans(worldWithDirectory(), new Uint8Array([0x50, 0x4b, 1, 2, 3]), 'BAD_FILE');
});
it('[R-IMP-014] TOO_MANY_ISSUES deletes the uploads', async () => {
  const bad = Array.from({ length: MAX_ISSUES + 5 }, (_, i) => lecture(String(i), { 7: 'x' }));
  await failsAndCleans(worldWithDirectory(), csvOf([SCHEDULE_HEADER, ...bad]), 'TOO_MANY_ISSUES');
});
it('[R-IMP-014] a file with the wrong content type is refused and deleted', async () => {
  const w = worldWithDirectory();
  w.files.types.set(`orgs/${ORG}/imports/${UNIT}/up1`, 'application/zip');
  await failsAndCleans(w, good(), 'BAD_FILE');
});
it('[R-IMP-014] a bad request still deletes the uploads it names', async () => {
  await failsAndCleans(worldWithDirectory(), good(), 'INVALID_INPUT', { termId: '../x' });
});
it('[R-IMP-014] a roster with a bad grading default deletes its upload', async () => {
  const w = worldWithDirectory();
  const fileRef = put(w.files, good(), 'up2');
  const input = { unitPath: UNIT_PATH, kind: 'roster', fileRef, termId: TERM_ID, term: TERM };
  expect(await code(startImport(w.admin, input, w.deps))).toBe('GRADING_DEFAULT_INVALID');
  expect(w.files.files.size).toBe(0);
  expect(records(w)).toHaveLength(1);
});
it('[R-IMP-014] a missing upload is an error and leaves nothing behind', async () => {
  const w = worldWithDirectory();
  const fileRef = `orgs/${ORG}/imports/${UNIT}/never`;
  const input = { unitPath: UNIT_PATH, kind: 'schedule', fileRef, termId: TERM_ID, term: TERM };
  expect(await code(startImport(w.admin, input, w.deps))).toBe('BAD_FILE');
});
it('[R-IMP-014] a storage failure while deleting never hides the original error', async () => {
  const w = worldWithDirectory();
  w.files.failRemove = true;
  const fileRef = put(w.files, new Uint8Array([97, 0, 98]), 'up3');
  const input = { unitPath: UNIT_PATH, kind: 'schedule', fileRef, termId: TERM_ID, term: TERM };
  expect(await code(startImport(w.admin, input, w.deps))).toBe('BAD_FILE');
  expect(records(w)).toEqual([]);
});
it('[R-IMP-014] someone who is not a unit admin cannot make the engine delete a file', async () => {
  const w = worldWithDirectory();
  const fileRef = put(w.files, good(), 'up4');
  const input = { unitPath: UNIT_PATH, kind: 'schedule', fileRef, termId: TERM_ID, term: TERM };
  const host = { ...w.admin, units: { [UNIT]: ['host' as const] } };
  expect(await code(startImport(host, input, w.deps))).toBe('NOT_AUTHORIZED');
  expect(w.files.files.size).toBe(1);
});

it('[R-IMP-014] a request with a bad unit path still deletes the uploads of a unit the caller administers', async () => {
  const w = worldWithDirectory();
  const fileRef = put(w.files, good(), 'up5');
  const input = { unitPath: 'nonsense', kind: 'schedule', fileRef, termId: TERM_ID, term: TERM };
  expect(await code(startImport(w.admin, input, w.deps))).not.toBe('none');
  expect(w.files.files.size).toBe(0);
  expect(records(w)).toHaveLength(1);
});
it('[R-IMP-014] an upload under a unit the caller does not administer is never deleted', async () => {
  const w = worldWithDirectory();
  const mine = put(w.files, good(), 'up6');
  const theirs = `orgs/${ORG}/imports/u2/up7`;
  w.files.files.set(theirs, good());
  const input = {
    unitPath: UNIT_PATH,
    kind: 'schedule',
    fileRef: mine,
    hostsFileRef: theirs,
    termId: '../x',
    term: TERM,
  };
  expect(await code(startImport(w.admin, input, w.deps))).toBe('INVALID_INPUT');
  expect(w.files.files.has(mine)).toBe(false);
  expect(w.files.files.has(theirs)).toBe(true);
});
it('[R-IMP-014] a request that is not an object, or names no valid upload, deletes nothing and fails plainly', async () => {
  const w = worldWithDirectory();
  put(w.files, good(), 'up8');
  for (const raw of [
    null,
    'x',
    { unitPath: UNIT_PATH, fileRef: 5, hostsFileRef: 'orgs/o1/imports/u1/../x' },
  ])
    expect(await code(startImport(w.admin, raw, w.deps))).not.toBe('none');
  expect(w.files.files.size).toBe(1);
});

it('[R-IMP-014] a failed destruction-record write never hides the error or stops the other files being deleted', async () => {
  const w = worldWithDirectory();
  const fileRef = put(w.files, new Uint8Array([97, 0, 98]), 'up9');
  const hostsFileRef = hostsFile(w);
  let calls = 0;
  const inner = w.deps.runtime;
  const runtime = {
    transact: <T>(fn: Parameters<typeof inner.transact<T>>[0]): Promise<T> =>
      ++calls === 1 ? inner.transact(fn) : Promise.reject(new Error('STORE_DOWN')),
  };
  const input = {
    unitPath: UNIT_PATH,
    kind: 'schedule',
    fileRef,
    hostsFileRef,
    termId: TERM_ID,
    term: TERM,
  };
  expect(await code(startImport(w.admin, input, { ...w.deps, runtime }))).toBe('BAD_FILE');
  expect(w.files.files.size).toBe(0);
  expect(records(w)).toEqual([]);
});
