import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, it } from 'vitest';
import * as exported from './index';

const root = resolve(__dirname, '../../..');
const firebase = JSON.parse(readFileSync(resolve(root, 'firebase.json'), 'utf8')) as {
  hosting: {
    rewrites: { source: string; function?: { functionId: string }; destination?: string }[];
    headers: { source: string; headers: { key: string; value: string }[] }[];
  };
};
const idsSource = readFileSync(resolve(root, 'apps/web/src/api/http/function-ids.ts'), 'utf8');
const adminSource = readFileSync(
  resolve(root, 'apps/web/src/api/http/function-ids-admin.ts'),
  'utf8',
);
const adminIds = [...adminSource.matchAll(/: '([A-Za-z]+-[A-Za-z]+)',/g)].map(
  (m) => m[1] as string,
);
const webIds = [...idsSource.matchAll(/: '([A-Za-z]+-[A-Za-z]+)',/g)].map((m) => m[1] as string);

/** Every deployed callable id, `group-key` for nested groups (Firebase's naming). */
function deployedIds(): string[] {
  const out: string[] = [];
  for (const [name, value] of Object.entries(exported)) {
    if (value && typeof value === 'object' && !('__endpoint' in value)) {
      for (const key of Object.keys(value)) out.push(`${name}-${key}`);
    }
  }
  return out;
}

it('[R-UX-053] the web function table: names only functions that exist in apps/functions', () => {
  const deployed = new Set(deployedIds());
  expect(webIds).toHaveLength(22);
  for (const id of webIds) expect(deployed.has(id), id).toBe(true);
});

it('[R-UX-053] the web function table: has one entry for every callable the web contract names', () => {
  const contract = readFileSync(resolve(root, 'apps/web/src/api/types.ts'), 'utf8');
  const names = [...contract.matchAll(/^ {2}'([a-zA-Z]+\.[a-zA-Z]+)': \{/gm)].map((m) => m[1]);
  expect(names.length).toBe(webIds.length);
  for (const name of names) expect(idsSource).toContain(`'${name}':`);
});

it('[R-API-006] same-origin Hosting rewrites: rewrites /api/<id> to the function, ahead of the catch-all', () => {
  const { rewrites } = firebase.hosting;
  const catchAll = rewrites.findIndex((r) => r.source === '**');
  for (const id of webIds) {
    const at = rewrites.findIndex((r) => r.source === `/api/${id}`);
    expect(at, id).toBeGreaterThanOrEqual(0);
    expect(at).toBeLessThan(catchAll);
    expect(rewrites[at]?.function?.functionId).toBe(id);
  }
});

it('[R-API-006] same-origin Hosting rewrites: answers every /api response with no-store and exposes the Date header', () => {
  const rule = firebase.hosting.headers.find((h) => h.source === '/api/**');
  const value = (key: string) => rule?.headers.find((h) => h.key === key)?.value;
  expect(value('Cache-Control')).toBe('no-store');
  expect(value('Access-Control-Expose-Headers')).toBe('Date');
});

it('[R-UX-080] the coordinator and admin function table names only functions that exist in apps/functions', () => {
  const deployed = new Set(deployedIds());
  expect(adminIds).toHaveLength(17);
  for (const id of adminIds) expect(deployed.has(id), id).toBe(true);
});

it('[R-UX-080] the coordinator and admin callables are reached through the same-origin rewrites, ahead of the catch-all', () => {
  const { rewrites } = firebase.hosting;
  const catchAll = rewrites.findIndex((r) => r.source === '**');
  for (const id of adminIds) {
    const at = rewrites.findIndex((r) => r.source === `/api/${id}`);
    expect(at, id).toBeGreaterThanOrEqual(0);
    expect(at).toBeLessThan(catchAll);
    expect(rewrites[at]?.function?.functionId).toBe(id);
  }
});
