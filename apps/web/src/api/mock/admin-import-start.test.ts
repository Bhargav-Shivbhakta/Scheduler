import { expect, it } from 'vitest';
import { tooLarge } from '../../screens/admin/import-model';
import { as, code, U1 } from './admin-test-kit';

type Server = ReturnType<typeof as>;
const TERM = 'term-2027-spring';
const start = async (s: Server, kind = 'roster') => {
  const up = (await s.call('imports.uploadUrl', { unitPath: U1, format: 'csv' })) as {
    fileRef: string;
  };
  return (await s.call('imports.start', {
    unitPath: U1,
    kind: kind as never,
    fileRef: up.fileRef,
    termId: TERM,
  })) as { importId: string };
};

const upload = async (s: Server) =>
  ((await s.call('imports.uploadUrl', { unitPath: U1, format: 'csv' })) as { fileRef: string })
    .fileRef;
const begin = async (s: Server, extra: object) =>
  s.call('imports.start', { unitPath: U1, fileRef: await upload(s), ...extra } as never);

it('[R-UX-089] the mock refuses a start without a term and the old faculty-file kind, as the server does', async () => {
  const s = as('coordinator');
  expect(await code(begin(s, { kind: 'schedule' }))).toBe('INVALID_INPUT');
  expect(await code(begin(s, { kind: 'hosts', termId: TERM }))).toBe('INVALID_INPUT');
  expect(await code(begin(s, { kind: 'roster', termId: TERM, hostsFileRef: 'f9' }))).toBe(
    'INVALID_INPUT',
  );
  expect(await code(begin(s, { kind: 'schedule', termId: TERM, hostsFileRef: 'f9' }))).toBe('OK');
});

it('[R-UX-089] a column mapping is letters and fields valid for the kind, at most 80', async () => {
  const s = as('coordinator');
  const bad = [{ a: 'room' }, { A: 'nonsense' }, { A: 'displayName' }, { ABCD: 'room' }];
  for (const mapping of bad)
    expect(
      await code(begin(s, { kind: 'schedule', termId: TERM, mapping })),
      JSON.stringify(mapping),
    ).toBe('INVALID_INPUT');
  expect(
    await code(begin(s, { kind: 'roster', termId: TERM, mapping: { A: 'displayName' } })),
  ).toBe('OK');
});

it('[R-UX-089] a refused file comes back as status refused with its category and starts nothing', async () => {
  const s = as('coordinator', 'live', ['refusedFile']);
  const r = (await begin(s, { kind: 'schedule', termId: TERM })) as {
    status: string;
    refusal: string;
  };
  expect(r).toMatchObject({ status: 'refused', refusal: 'grades' });
  expect(await code(begin(s, { kind: 'schedule', termId: TERM }))).toBe('OK');
});

it('[R-UX-089] a fix is an object with a type, and the map and instructor fixes carry what they need', async () => {
  const s = as('coordinator');
  const { importId } = await start(s);
  const call = (fix: unknown) =>
    code(
      s.call('imports.fix', {
        unitPath: U1,
        importId,
        issueId: 'COLUMN_UNMAPPED:1:D',
        fix,
      } as never),
    );
  expect(await call('map_column')).toBe('INVALID_INPUT');
  expect(await call({ type: 'map_column', column: 'D' })).toBe('INVALID_INPUT');
  expect(await call({ type: 'map_column', column: 'd', field: 'section' })).toBe('INVALID_INPUT');
  expect(await call({ type: 'map_column', column: 'D', field: 'section' })).toBe('OK');
});

it("[R-UX-089] the upload address allows 5 MB (5 x 1024 x 1024 bytes), the server's limit", async () => {
  const s = as('coordinator');
  const out = (await s.call('imports.uploadUrl', { unitPath: U1, format: 'csv' })) as {
    maxBytes: number;
  };
  expect(out.maxBytes).toBe(5_242_880);
  expect(tooLarge(5_242_880, out.maxBytes)).toBe(false);
  expect(tooLarge(5_242_881, out.maxBytes)).toBe(true);
});

it('[R-UX-089] a file over the limits is FILE_TOO_LARGE or TOO_MANY_ROWS, each with its own fixed sentence naming the limit', async () => {
  const s = as('coordinator');
  s.failNext('imports.start', 'FILE_TOO_LARGE');
  const big = await begin(s, { kind: 'schedule', termId: TERM }).catch((e: unknown) => e);
  expect(big).toMatchObject({
    code: 'FILE_TOO_LARGE',
    message: 'That file is too large. Files can be up to 5 MB.',
  });
  s.failNext('imports.start', 'TOO_MANY_ROWS');
  const rows = await begin(s, { kind: 'schedule', termId: TERM }).catch((e: unknown) => e);
  expect(rows).toMatchObject({
    code: 'TOO_MANY_ROWS',
    message: 'That file has too many rows. Files can have up to 20,000 rows.',
  });
});
