import { expect, it } from 'vitest';
import { progressOf } from '../../screens/admin/import-model';
import type { ImportStatus } from '../types';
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
    ['imports.get', { jobPath: `${U1}/imports/i1` }],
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
  const path = `${U1}/imports/${importId}`;
  const saving = (await s.call('imports.get', { jobPath: path })) as ImportStatus;
  expect(saving).toMatchObject({ status: 'committing', counts: { staged: 1280 } });
  expect(progressOf(saving)).toEqual({ done: 412, total: 1280 });
  const saved = (await s.call('imports.get', { jobPath: path })) as ImportStatus;
  expect(saved.status).toBe('committed');
  expect(progressOf(saved)).toEqual({ done: 1280, total: 1280 });
  // Never a row, a file reference or a cell (L18-5).
  expect(Object.keys(saved).sort()).toEqual(
    [
      'commit',
      'counts',
      'createdAt',
      'destruction',
      'importId',
      'issues',
      'kind',
      'refusal',
      'status',
      'term',
    ].sort(),
  );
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
  const list = (await s.call('members.list', { unitPath: U1 })) as {
    members: { personId: string; active: boolean }[];
  };
  expect(list.members.find((m) => m.personId === 'p-m6')?.active).toBe(true);
  expect(await code(s.call('imports.reinstate', input))).toBe('NOT_FOUND');
  expect(await code(s.call('imports.reinstate', { ...input, personId: 'p-zz' }))).toBe('NOT_FOUND');
});
