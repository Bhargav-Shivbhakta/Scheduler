import { ImportError } from '@scheduler/engine-import';
import type { ImportDeps } from '@scheduler/engine-import';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  importCallableCode,
  importsCommit,
  importsFix,
  importsIssues,
  importsPreviewRemovals,
  importsReinstate,
  importsStart,
} from './import-handlers';
import type { ImportRuntimes } from './import-handlers';
import { MemoryRuntime, seedRuntime } from './memory-runtime.fakes';

let rt: ImportRuntimes;
const UNIT = 'orgs/orgA/units/u1';

/** Import storage that holds nothing: every job is "not found". */
const empty = {
  transact: (fn: (s: unknown) => Promise<unknown>) =>
    fn({
      tx: { get: () => Promise.resolve(undefined), list: () => Promise.resolve([]) },
      now: () => new Date(0),
      newId: () => 'x',
    }),
} as unknown as ImportDeps['runtime'];

beforeEach(() => {
  const identity = new MemoryRuntime();
  seedRuntime(identity);
  identity.put(`${UNIT}/memberships/adminA`, {
    orgId: 'orgA',
    personId: 'adminA',
    roles: ['unit_admin'],
    active: true,
  });
  rt = { identity, imports: { runtime: empty } as ImportDeps };
});

async function codeOf(p: Promise<unknown>): Promise<string> {
  try {
    await p;
  } catch (e) {
    return importCallableCode(e).code;
  }
  return 'ok';
}

const CALLS: [string, (t: string, d: unknown) => Promise<unknown>][] = [
  ['start', (t, d) => importsStart(t, d, rt)],
  ['issues', (t, d) => importsIssues(t, d, rt)],
  ['fix', (t, d) => importsFix(t, d, rt)],
  ['commit', (t, d) => importsCommit(t, d, rt)],
  ['previewRemovals', (t, d) => importsPreviewRemovals(t, d, rt)],
  ['reinstate', (t, d) => importsReinstate(t, d, rt)],
];

describe('import callables', () => {
  it('[R-SEC-013] a worker, a signed-out caller and an invalid token are denied on every call', async () => {
    const ref = { unitPath: UNIT, importId: 'i1' };
    const data: Record<string, unknown> = {
      start: { unitPath: UNIT, kind: 'schedule', fileRef: 'orgs/orgA/imports/u1/f1', termId: 't1' },
      issues: ref,
      fix: { ...ref, issueId: 'x', fix: { type: 'accept' } },
      commit: ref,
      previewRemovals: ref,
      reinstate: { unitPath: UNIT, termId: 't1', personId: 'p1' },
    };
    for (const [name, call] of CALLS)
      for (const t of ['tW', undefined, 'nope'])
        expect(await codeOf(call(t as string, data[name])), name).toBe('permission-denied');
  });

  it('[R-SEC-014] rejects unknown fields and non-objects with a plain invalid-argument error', async () => {
    for (const [name, call] of CALLS) {
      expect(await codeOf(call('tA', { unitPath: UNIT, orgId: 'orgB' })), name).toBe(
        'invalid-argument',
      );
      expect(await codeOf(call('tA', null)), name).toBe('invalid-argument');
      expect(await codeOf(call('tA', ['x'])), name).toBe('invalid-argument');
    }
  });

  it('a valid request from a unit admin reaches the engine and an unknown job is not-found', async () => {
    expect(await codeOf(importsIssues('tA', { unitPath: UNIT, importId: 'i1' }, rt))).toBe(
      'not-found',
    );
    expect(await codeOf(importsPreviewRemovals('tA', { unitPath: UNIT, importId: 'i1' }, rt))).toBe(
      'not-found',
    );
  });
});

describe('importCallableCode', () => {
  it('keeps the engine code for the screen and hides unknown errors', () => {
    expect(importCallableCode(new ImportError('OPEN_ISSUES', 'Fix the issues first.'))).toEqual({
      code: 'failed-precondition',
      message: 'Fix the issues first.',
      appCode: 'OPEN_ISSUES',
    });
    expect(importCallableCode(new Error('secret detail')).code).toBe('internal');
  });

  it('maps every engine code to a callable code', () => {
    const codes = ['INVALID_INPUT', 'BAD_FILE', 'NOT_FOUND', 'NOT_WIRED', 'WRONG_STATE'] as const;
    const out = codes.map((c) => importCallableCode(new ImportError(c, 'x')).code);
    expect(out).toEqual([
      'invalid-argument',
      'invalid-argument',
      'not-found',
      'unimplemented',
      'failed-precondition',
    ]);
  });
});
