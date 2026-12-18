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
const fixAll = async (s: Server, importId: string) => {
  const out = (await s.call('imports.issues', { unitPath: U1, importId })) as {
    issues: { id: string; severity: string; fixes: string[] }[];
  };
  for (const i of out.issues.filter((x) => x.severity === 'blocking'))
    await s.call('imports.fix', {
      unitPath: U1,
      importId,
      issueId: i.id,
      fix: { type: 'map_column', column: 'D', field: 'section' },
    });
};

it('[R-UX-092] the mock server refuses every imports callable in a trial org with NOT_AUTHORIZED (the real refusal is pending in T2-017)', async () => {
  const s = as('coordinator', 'trial');
  const inputs: [string, object][] = [
    ['imports.uploadUrl', { unitPath: U1, format: 'csv' }],
    ['imports.start', { unitPath: U1, kind: 'roster', fileRef: 'f1', termId: TERM }],
    ['imports.get', { jobPath: 'orgs/o1/imports/i1' }],
    ['imports.issues', { unitPath: U1, importId: 'i1' }],
    ['imports.fix', { unitPath: U1, importId: 'i1', issueId: 'x', fix: { type: 'accept' } }],
    ['imports.previewHosts', { unitPath: U1, importId: 'i1' }],
    ['imports.previewRemovals', { unitPath: U1, importId: 'i1' }],
    ['imports.commit', { unitPath: U1, importId: 'i1' }],
    ['imports.reinstate', { unitPath: U1, termId: 't1', personId: 'p' }],
  ];
  for (const [name, input] of inputs)
    expect(await code(s.call(name as never, input as never)), name).toBe('NOT_AUTHORIZED');
});

it('[R-UX-089] a second import of the same kind is IMPORT_IN_PROGRESS and carries when the first started', async () => {
  const s = as('coordinator');
  await start(s);
  await expect(start(s)).rejects.toMatchObject({
    code: 'IMPORT_IN_PROGRESS',
    details: { startedAt: expect.any(String) },
  });
  expect(await code(start(s, 'schedule'))).toBe('OK');
});

it("[R-UX-089] the issues list holds more than 200 of one code and the whole count is the server's", async () => {
  const s = as('coordinator');
  const { importId } = await start(s);
  const out = (await s.call('imports.issues', { unitPath: U1, importId })) as {
    issues: { code: string }[];
    open: number;
  };
  expect(out.issues.filter((i) => i.code === 'EMAIL_DOMAIN')).toHaveLength(250);
  expect(out.open).toBe(1);
});

it("[R-UX-089] commit asks for every confirmation in the engine's order", async () => {
  const s = as('coordinator');
  const { importId } = await start(s);
  const commit = (extra: object) =>
    s.call('imports.commit', { unitPath: U1, importId, ...extra } as never);
  expect(await code(commit({}))).toBe('OPEN_ISSUES');
  await fixAll(s, importId);
  expect(await code(commit({}))).toBe('ATTESTATION_REQUIRED');
  expect(await code(commit({ attestStudentEmployees: true, confirmRemovals: 24 }))).toBe(
    'REMOVALS_NOT_CONFIRMED',
  );
  expect(await code(commit({ attestStudentEmployees: true, confirmRemovals: 25 }))).toBe(
    'SECOND_CONFIRMATION_REQUIRED',
  );
  expect(
    await code(
      commit({ attestStudentEmployees: true, confirmRemovals: 25, confirmRemovalsAgain: true }),
    ),
  ).toBe('ADDITIONS_NOT_CONFIRMED');
  expect(
    await commit({
      attestStudentEmployees: true,
      confirmRemovals: 25,
      confirmRemovalsAgain: true,
      confirmAdditions: 30,
    }),
  ).toEqual({ status: 'committed' });
});

it('[R-UX-089] a removal preview names people, is audited, and says when a second confirmation is needed', async () => {
  const s = as('coordinator');
  const { importId } = await start(s);
  const out = (await s.call('imports.previewRemovals', { unitPath: U1, importId })) as {
    count: number;
    needsSecondConfirmation: boolean;
  };
  expect(out).toMatchObject({ count: 25, needsSecondConfirmation: true });
  expect(s.state.admin.disclosures).toContain('imports.previewRemovals:u1');
});

it('[R-UX-089] a commit that is still saving reports its progress, and a retried commit shows the server status', async () => {
  const s = as('coordinator', 'live', ['slowCommit']);
  const { importId } = await start(s, 'schedule');
  await fixAll(s, importId);
  expect(await s.call('imports.commit', { unitPath: U1, importId })).toEqual({
    status: 'committing',
  });
  expect(await s.call('imports.commit', { unitPath: U1, importId })).toEqual({
    status: 'committing',
  });
  const path = `orgs/o1/imports/${importId}`;
  expect(await s.call('imports.get', { jobPath: path })).toMatchObject({
    status: 'committing',
    done: 412,
    total: 1280,
  });
  expect(await s.call('imports.get', { jobPath: path })).toMatchObject({
    status: 'committed',
    done: 1280,
  });
});

it('[R-UX-081] an unknown import is NOT_FOUND and a bad file type INVALID_INPUT', async () => {
  const s = as('coordinator');
  expect(await code(s.call('imports.issues', { unitPath: U1, importId: 'nope' }))).toBe(
    'NOT_FOUND',
  );
  expect(await code(s.call('imports.uploadUrl', { unitPath: U1, format: 'exe' as never }))).toBe(
    'INVALID_INPUT',
  );
});

it('[R-UX-081] reinstating a removed person makes them active again, once, and anyone else is NOT_FOUND', async () => {
  const s = as('coordinator');
  const input = { unitPath: U1, termId: 't1', personId: 'p-m6' };
  expect(await s.call('imports.reinstate', input)).toEqual({ slotsRestored: false });
  const list = (await s.call('members.list', { unitPath: U1, page: 0 })) as {
    members: { personId: string; active: boolean }[];
  };
  expect(list.members.find((m) => m.personId === 'p-m6')?.active).toBe(true);
  expect(await code(s.call('imports.reinstate', input))).toBe('NOT_FOUND');
  expect(await code(s.call('imports.reinstate', { ...input, personId: 'p-zz' }))).toBe('NOT_FOUND');
});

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
