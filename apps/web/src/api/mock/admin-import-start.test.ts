import { expect, it } from 'vitest';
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
