import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';

const DIR = new URL('../../.github/workflows/', import.meta.url).pathname;
const read = (name: string): string => readFileSync(join(DIR, name), 'utf8');
const code = (name: string): string =>
  read(name)
    .split('\n')
    .filter((l) => !/^\s*#/.test(l))
    .join('\n');

it('[R-PRV-033] only the trial-admin workflow names the trial org or its tool; no other workflow can purge it', () => {
  for (const name of readdirSync(DIR)) {
    if (name === 'trial-admin.yml') continue;
    expect(code(name), name).not.toMatch(/sdsu-trial|trial-org\/cli|TRIAL_ORG_ID|DELETE SDSU/);
  }
});

it('[R-PRV-033] trial-admin runs only in the staging-admin environment, on main, by hand, in the staging project', () => {
  const text = code('trial-admin.yml');
  expect(text).toMatch(/on:\n\s+workflow_dispatch:/);
  expect(text).not.toMatch(/\n\s+(push|pull_request|schedule):/);
  expect(text.match(/environment:\s*(\S+)/g)).toEqual(['environment: staging-admin']);
  expect(text).toContain("github.ref == 'refs/heads/main'");
  expect(text).toContain('PROJECT_ID: scheduler-9f248');
  expect([...new Set(text.match(/scheduler-[a-z0-9]+/g))]).toEqual(['scheduler-9f248']);
  expect(text).not.toMatch(/production|--project|firebase-tools/);
});

it('[R-SEC-067] trial-admin signs in with Workload Identity, has no key or secret, and passes inputs only as environment variables', () => {
  const text = code('trial-admin.yml');
  expect(text).toMatch(/uses:\s*google-github-actions\/auth@[0-9a-f]{40}\s/);
  expect(text).toContain('workload_identity_provider: ${{ vars.WIF_PROVIDER }}');
  expect(text).not.toMatch(/credentials_json|FIREBASE_TOKEN|\$\{\{\s*secrets\./);
  const run = text.slice(text.indexOf('run: |'));
  expect(run).not.toContain('${{');
  expect(text).toMatch(/CONFIRM: \$\{\{ inputs\.confirm \}\}/);
});

it('[R-PRV-033] the tool takes the confirm text from the environment, defaults to refusing, and the purge refuses a project marked production', () => {
  const cli = readFileSync(new URL('../trial-org/cli.ts', import.meta.url), 'utf8');
  expect(cli).toContain("env['CONFIRM'] ?? ''");
  expect(cli).toContain('productionRefusals(guardEnv)');
});
