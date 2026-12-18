import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, it } from 'vitest';
import * as exported from './index';

const root = resolve(__dirname, '../../..');
const firebase = JSON.parse(readFileSync(resolve(root, 'firebase.json'), 'utf8')) as {
  hosting: { rewrites: { source: string; function?: { functionId: string } }[] };
};
const NEW_IDS = [
  'session-me',
  'members-list',
  'events-listUnit',
  'imports-get',
  'overcap-list',
  'overcap-get',
];

function deployed(): Set<string> {
  const out = new Set<string>();
  for (const [name, value] of Object.entries(exported)) {
    if (value && typeof value === 'object' && !('__endpoint' in value))
      for (const key of Object.keys(value)) out.add(`${name}-${key}`);
  }
  return out;
}

it('[R-API-043] the six T2-018 reads are deployed callables with a same-origin /api rewrite ahead of the catch-all', () => {
  const ids = deployed();
  const { rewrites } = firebase.hosting;
  const catchAll = rewrites.findIndex((r) => r.source === '**');
  for (const id of NEW_IDS) {
    expect(ids.has(id), id).toBe(true);
    const at = rewrites.findIndex((r) => r.source === `/api/${id}`);
    expect(at, id).toBeGreaterThanOrEqual(0);
    expect(at).toBeLessThan(catchAll);
    expect(rewrites[at]?.function?.functionId).toBe(id);
  }
});

it('[R-API-043] each new /api route answers no-store through the shared /api/** header rule', () => {
  const hosting = JSON.parse(readFileSync(resolve(root, 'firebase.json'), 'utf8')).hosting as {
    headers: { source: string; headers: { key: string; value: string }[] }[];
  };
  const rule = hosting.headers.find((h) => h.source === '/api/**');
  expect(rule?.headers.find((h) => h.key === 'Cache-Control')?.value).toBe('no-store');
});
