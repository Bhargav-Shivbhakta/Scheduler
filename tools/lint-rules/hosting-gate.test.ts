import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { expect, it } from 'vitest';

const ROOT = new URL('../../', import.meta.url).pathname;
const read = (path: string): string => readFileSync(join(ROOT, path), 'utf8');
const GATE = 'pnpm --filter @scheduler/web check:production -- --release';
const PREVIEW_CHECK = 'pnpm --filter @scheduler/web check:preview';
const PREVIEW_CONFIG = 'deploy/preview/firebase.json';
const TRIAL_CONFIG = 'deploy/trial/firebase.json';
const TRIAL_CHECK = 'pnpm --filter @scheduler/web check:staging';
const TRIAL_WORKFLOW = '.github/workflows/deploy-trial-web.yml';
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
    const gate =
      path === PREVIEW_CONFIG ? PREVIEW_CHECK : path === TRIAL_CONFIG ? TRIAL_CHECK : GATE;
    expect(
      config.hosting.predeploy?.some((c) => c === gate || c.startsWith(`${gate} -- `)),
      path,
    ).toBe(true);
  }
});

const PLAIN_DEPLOY_ALLOWED = new Set(['deploy-web.yml', 'deploy-staging.yml']);
const PLAIN_DEPLOY = /firebase(?:-tools(?:@\S+)?)?\s+(?:--?[\w-]+(?:[ =]\S+)?\s+)*deploy\b/;

it('[R-SEC-060] the preview config is only ever deployed to a preview channel, never live', () => {
  for (const name of readdirSync(join(ROOT, '.github/workflows'))) {
    const joined = read(`.github/workflows/${name}`).replace(/\\\n\s*/g, ' ');
    // Only the release workflow and the staging back-end workflow may run a plain deploy.
    if (!PLAIN_DEPLOY_ALLOWED.has(name)) expect(joined, name).not.toMatch(PLAIN_DEPLOY);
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

// ---- T2-017: the staging back-end workflow ----
const STAGING_WORKFLOW = '.github/workflows/deploy-staging.yml';
const STAGING_PROJECT = 'scheduler-9f248';
const flat = (path: string): string =>
  read(path)
    .replace(/\\\n\s*/g, ' ')
    .replace(/>-\n\s+/g, '');
const lines = (text: string): string[] => text.split('\n').filter((l) => !/^\s*#/.test(l));

it('[R-SEC-066] the staging workflow can never deploy hosting, and names no hosting config or target', () => {
  const text = lines(flat(STAGING_WORKFLOW)).join('\n');
  expect(text).toMatch(PLAIN_DEPLOY);
  const only = /--only\s+(\S+)/.exec(text.replace(/\n\s+/g, ' '))?.[1] ?? '';
  expect(only.split(',').sort()).toEqual([
    'firestore:indexes',
    'firestore:rules',
    'functions',
    'storage',
  ]);
  expect(text).not.toMatch(/hosting/);
  expect(text).toContain('--config platform/firebase/firebase.json');
  expect(text).not.toMatch(/deploy-preview|deploy\/preview|--config\s+firebase\.json/);
});

it('[R-SEC-066] the staging workflow can only target the staging project, never one marked production', () => {
  const text = lines(flat(STAGING_WORKFLOW)).join('\n');
  const ids = new Set(text.match(/scheduler-[a-z0-9]+/g) ?? []);
  expect([...ids]).toEqual([STAGING_PROJECT]);
  expect(text).toContain(`PROJECT_ID: ${STAGING_PROJECT}`);
  const projects = [...text.matchAll(/--project\s+("?)([^\s"]+)\1/g)].map((m) => m[2]);
  expect(projects).toEqual(['$PROJECT_ID']);
  expect(text).not.toMatch(/FIREBASE_PROJECT_ID|environment:\s*production|production/i);
  expect(text).toMatch(/environment:\s*staging/);
  expect(text).not.toMatch(/tags:/);
  // Only the release workflow may run on a v* tag or in the production environment.
  for (const name of readdirSync(join(ROOT, '.github/workflows'))) {
    if (name === 'deploy-web.yml' || name === 'deploy-staging.yml') continue;
    expect(read(`.github/workflows/${name}`), name).not.toMatch(/environment:\s*production/);
  }
});

it('[R-SEC-066] every config that can deploy runs the target guard first in every predeploy', () => {
  for (const path of firebaseConfigs()) {
    const config = JSON.parse(read(path)) as Record<string, unknown>;
    const parts = ['firestore', 'storage', 'functions', 'hosting'].flatMap((key) => {
      const value = config[key];
      return value === undefined ? [] : Array.isArray(value) ? value : [value];
    }) as { predeploy?: string[] }[];
    for (const part of parts) {
      const pre = part.predeploy ?? [];
      const guard =
        path === 'firebase.json'
          ? 'node tools/deploy/require-target.mjs'
          : 'node ../../tools/deploy/require-target.mjs';
      const preview = path === PREVIEW_CONFIG ? pre.slice(0, 2) : pre.slice(0, 1);
      expect(preview.includes(guard), `${path}: ${JSON.stringify(pre)}`).toBe(true);
      expect(pre.indexOf(guard), path).toBeLessThanOrEqual(path === PREVIEW_CONFIG ? 1 : 0);
    }
  }
});

it('[R-SEC-067] the staging workflow signs in with Workload Identity and has no key, token or secret', () => {
  const text = lines(flat(STAGING_WORKFLOW)).join('\n');
  expect(text).toMatch(/uses:\s*google-github-actions\/auth@[0-9a-f]{40}\s/);
  expect(text).toContain('workload_identity_provider: ${{ vars.WIF_PROVIDER }}');
  expect(text).toContain('service_account: ${{ vars.WIF_SERVICE_ACCOUNT }}');
  expect(text).toMatch(/id-token:\s*write/);
  expect(text).not.toMatch(
    /credentials_json|FIREBASE_TOKEN|GOOGLE_APPLICATION_CREDENTIALS|\$\{\{\s*secrets\./,
  );
  expect(text).not.toMatch(/--token|--key|\.json"?\s*>/);
  // id-token: write is granted to the deploy job only, never to the whole workflow.
  expect(text).toMatch(/permissions:\n\s+contents: read\n\n/);
});

it('[R-SEC-066] the trial web workflow only deploys the trial preview channel of the staging project, never the live site', () => {
  const text = lines(flat(TRIAL_WORKFLOW)).join('\n').replace(/\n\s+/g, ' ');
  expect(text).toMatch(/hosting:channel:deploy trial --expires 30d/);
  expect(text).not.toMatch(PLAIN_DEPLOY);
  expect(text).toContain('--config deploy/trial/firebase.json');
  expect([...new Set(text.match(/scheduler-[a-z0-9]+/g) ?? [])]).toEqual([STAGING_PROJECT]);
  expect([...text.matchAll(/--project\s+("?)([^\s"]+)\1/g)].map((m) => m[2])).toEqual([
    '$PROJECT_ID',
  ]);
  expect(text).toMatch(/environment:\s*staging/);
  expect(text).not.toMatch(/production|tags:|--only/);
  expect(text).toMatch(/cron: '\d+ \d+ \* \* 1'/);
});

it('[R-SEC-067] the trial web workflow signs in with Workload Identity and has no key, token or secret', () => {
  const text = lines(flat(TRIAL_WORKFLOW)).join('\n');
  expect(text).toMatch(/uses:\s*google-github-actions\/auth@[0-9a-f]{40}\s/);
  expect(text).toContain('workload_identity_provider: ${{ vars.WIF_PROVIDER }}');
  expect(text).not.toMatch(
    /credentials_json|FIREBASE_TOKEN|GOOGLE_APPLICATION_CREDENTIALS|\$\{\{\s*secrets\./,
  );
  expect(text).toMatch(/permissions:\n\s+contents: read\n\n/);
});

it('[R-SEC-066] the trial hosting config runs the target guard, then the staging build and its check, and lists no other service', () => {
  const config = JSON.parse(read(TRIAL_CONFIG)) as Record<string, { predeploy: string[] }>;
  expect(Object.keys(config)).toEqual(['hosting']);
  expect(config['hosting']?.predeploy).toEqual([
    'node ../../tools/deploy/require-target.mjs',
    'pnpm --filter @scheduler/web build:staging',
    TRIAL_CHECK,
  ]);
  expect(read('apps/web/package.json')).toContain(
    '"build:staging": "VITE_API_MODE=http vite build"',
  );
});
