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
const pendingSource = readFileSync(
  resolve(root, 'apps/web/src/api/http/function-ids-host.ts'),
  'utf8',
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
  expect(webIds).toHaveLength(40);
  for (const id of webIds) expect(deployed.has(id), id).toBe(true);
});

it('[R-UX-053] the web function table: has one entry for every callable the web contract names', () => {
  const contract = ['types.ts', 'types-trial.ts', 'types-host.ts']
    .map((f) => readFileSync(resolve(root, 'apps/web/src/api', f), 'utf8'))
    .join('\n');
  const names = [...contract.matchAll(/^ {2}'([a-zA-Z]+\.[a-zA-Z]+)': \{/gm)].map((m) => m[1]);
  // The host reads T2-019 adds have their ids in `function-ids-host.ts` until they are deployed.
  const pendingIds = [...pendingSource.matchAll(/: '([A-Za-z]+-[A-Za-z]+)',/g)];
  expect(names.length).toBe(webIds.length + pendingIds.length);
  for (const name of names) expect(idsSource + pendingSource, name).toContain(`'${name}':`);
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
