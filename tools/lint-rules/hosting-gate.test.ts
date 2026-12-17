import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { expect, it } from 'vitest';

const ROOT = new URL('../../', import.meta.url).pathname;
const read = (path: string): string => readFileSync(join(ROOT, path), 'utf8');
const GATE = 'pnpm --filter @scheduler/web check:production -- --release';
const PREVIEW_CHECK = 'pnpm --filter @scheduler/web check:preview';
const PREVIEW_CONFIG = 'deploy/preview/firebase.json';
const SKIP = new Set(['node_modules', '.git', 'dist', 'reports', 'coverage']);

function firebaseConfigs(dir = ROOT, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    if (SKIP.has(name)) continue;
    const path = join(dir, name);
    if (statSync(path).isDirectory()) firebaseConfigs(path, out);
    else if (/^firebase.*\.json$|\.firebase\.json$/.test(name)) out.push(relative(ROOT, path));
  }
  return out;
}

it('[R-SEC-060] every Firebase config in the repo that can deploy hosting runs a gate first', () => {
  const configs = firebaseConfigs();
  expect(configs).toContain('firebase.json');
  for (const path of configs) {
    const config = JSON.parse(read(path)) as { hosting?: { predeploy?: string[] } };
    if (config.hosting === undefined) continue;
    const gate = path === PREVIEW_CONFIG ? PREVIEW_CHECK : GATE;
    expect(
      config.hosting.predeploy?.some((c) => c === gate || c.startsWith(`${gate} -- `)),
      path,
    ).toBe(true);
  }
});

const PLAIN_DEPLOY = /firebase(?:-tools(?:@\S+)?)?\s+(?:--?[\w-]+(?:[ =]\S+)?\s+)*deploy\b/;

it('[R-SEC-060] the preview config is only ever deployed to a preview channel, never live', () => {
  for (const name of readdirSync(join(ROOT, '.github/workflows'))) {
    const joined = read(`.github/workflows/${name}`).replace(/\\\n\s*/g, ' ');
    // Only the release workflow may run a plain deploy, and it uses the gated root config.
    if (name !== 'deploy-web.yml') expect(joined, name).not.toMatch(PLAIN_DEPLOY);
    if (joined.includes(PREVIEW_CONFIG)) expect(joined, name).toContain('hosting:channel:deploy');
  }
  const predeploy = (JSON.parse(read(PREVIEW_CONFIG)) as { hosting: { predeploy: string[] } })
    .hosting.predeploy;
  expect(predeploy[0]).toBe('node ../../tools/deploy/require-preview-channel.mjs');
  expect(read('tools/deploy/require-preview-channel.mjs')).toContain("CEO_PREVIEW_CHANNEL !== '1'");
});

it('[R-SEC-060] the plain-deploy pattern catches the usual spellings', () => {
  for (const cmd of [
    'firebase deploy',
    'npx firebase deploy --only hosting',
    'npx --yes firebase-tools@13.29.1 deploy',
    'npx firebase-tools@latest deploy',
    'npx firebase-tools@^13 deploy --only hosting',
  ])
    expect(cmd).toMatch(PLAIN_DEPLOY);
  expect('firebase-tools@13.29.1 hosting:channel:deploy x').not.toMatch(PLAIN_DEPLOY);
});

it('[R-SEC-060] the platform deploy script never deploys hosting', () => {
  const script = read('tools/deploy/deploy.sh');
  expect(script).toContain('--only firestore,storage,functions');
  expect(script).not.toMatch(/--only[^\n]*hosting/);
});
