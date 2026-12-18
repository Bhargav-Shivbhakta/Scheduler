import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { CODE_ALIAS, GENERIC_CODES } from './code-alias';
import { fetchOf, json, make } from './test-kit';
import { ERROR_CODES } from '../types';

type Any = (name: string, input: unknown) => Promise<unknown>;
const call = (appCode: string, name: string, input: unknown = {}) => {
  const t = make(
    fetchOf(() => json({ error: { message: 'x', details: { appCode } } }, { status: 400 })),
  );
  return (t.call as unknown as Any)(name, input).catch((e: unknown) => e);
};

const DECIDE = { requestPath: 'orgs/o1/units/u1/overcapRequests/r1', version: 3, decision: {} };

it.each([
  ['STALE_VERSION', 'VERSION_CONFLICT'],
  ['SELF_DECISION', 'SELF_DECISION'],
  ['ALLOCATION_TOO_LOW', 'OVER_CAP_NOT_APPROVABLE'],
  ['OVER_CAP_NOT_APPROVABLE', 'OVER_CAP_NOT_APPROVABLE'],
  ['REQUEST_NOT_PENDING', 'REQUEST_NOT_PENDING'],
  ['REQUEST_EXPIRED', 'REQUEST_EXPIRED'],
  ['REQUEST_NOT_FOUND', 'REQUEST_NOT_FOUND'],
])(
  'the HTTP adapter: [R-UX-081] overcap.decide %s reaches the screen as %s',
  async (server, screen) => {
    expect(await call(server, 'overcap.decide', DECIDE)).toMatchObject({ code: screen });
  },
);

it('the HTTP adapter: [R-UX-081] every typed code a wired callable can send is known or deliberately generic', () => {
  const root = new URL('../../../../functions/src/', import.meta.url);
  const known = new Set<string>([...ERROR_CODES, ...Object.keys(CODE_ALIAS), ...GENERIC_CODES]);
  const files = [
    'booking-handlers.ts',
    'identity-handlers.ts',
    'reports-handlers.ts',
    'import-handlers.ts',
  ];
  const unknown: string[] = [];
  for (const f of files) {
    const source = readFileSync(new URL(f, root), 'utf8');
    const block = /const CODES = \{([^}]*)\}/s.exec(source)?.[1] ?? '';
    expect(block, f).not.toBe('');
    for (const m of block.matchAll(/^\s+([A-Z_]+):/gm))
      if (!known.has(m[1] ?? '')) unknown.push(`${f}:${m[1] ?? ''}`);
  }
  expect(unknown).toEqual([]);
});

it('the HTTP adapter: [R-UX-081] imports.start posts the exact body the server takes: term, files and mapping, never a faculty kind', async () => {
  let body = '';
  const t = make(
    fetchOf((_u, init) => {
      body = String(init.body);
      return json({
        result: { importId: 'i1', status: 'review', refusal: null, counts: {}, issues: 0 },
      });
    }),
  );
  await (t.call as unknown as Any)('imports.start', {
    unitPath: 'orgs/o1/units/u1',
    kind: 'schedule',
    fileRef: 'f1',
    hostsFileRef: 'f2',
    termId: 'term-1',
    mapping: { D: 'room' },
  });
  expect(JSON.parse(body)).toEqual({
    data: {
      unitPath: 'orgs/o1/units/u1',
      kind: 'schedule',
      fileRef: 'f1',
      hostsFileRef: 'f2',
      termId: 'term-1',
      mapping: { D: 'room' },
    },
  });
});

it('the HTTP adapter: [R-UX-081] imports.fix posts the fix as an object with its type', async () => {
  let body = '';
  const t = make(
    fetchOf((_u, init) => {
      body = String(init.body);
      return json({ result: { open: 0 } });
    }),
  );
  await (t.call as unknown as Any)('imports.fix', {
    unitPath: 'orgs/o1/units/u1',
    importId: 'i1',
    issueId: 'x',
    fix: { type: 'map_column', column: 'D', field: 'room' },
  });
  expect(JSON.parse(body).data.fix).toEqual({ type: 'map_column', column: 'D', field: 'room' });
});

it('the HTTP adapter: [R-UX-081] the access callables send their dates beside the code and the screen still reads them', async () => {
  const t = make(
    fetchOf(() =>
      json(
        { error: { message: 'x', details: { appCode: 'END_AFTER_TERM', latest: '2027-05-21' } } },
        { status: 400 },
      ),
    ),
  );
  const e = await (t.call as unknown as Any)('access.extend', {}).catch((x: unknown) => x);
  expect(e).toMatchObject({ code: 'END_AFTER_TERM', details: { latest: '2027-05-21' } });
});
