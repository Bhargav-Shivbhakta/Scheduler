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
    // The release workflow runs the read-only `owner-list-verify` of the same tool, nothing else.
    const text =
      name === 'deploy-web.yml'
        ? code(name).replaceAll('trial-org/cli.ts owner-list-verify', '')
        : code(name);
    expect(text, name).not.toMatch(/sdsu-trial|trial-org\/cli|DELETE SDSU/);
  }
  expect(code('deploy-web.yml')).not.toMatch(/cli\.ts (purge|bootstrap|seed|owner-list )/);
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
  expect(text).not.toMatch(/credentials_json|FIREBASE_TOKEN/);
  // Only the two environment secrets of staging-admin; nothing else may come from `secrets`.
  const used = [...text.matchAll(/\$\{\{\s*secrets\.(\w+)/g)].map((m) => m[1]);
  expect(used.sort()).toEqual(['PLATFORM_OWNER_SDSU_EMAIL', 'TRIAL_LINK_PEPPER']);
  const run = text.slice(text.indexOf('run: |'));
  expect(run).not.toContain('${{');
  expect(text).toMatch(/CONFIRM: \$\{\{ inputs\.confirm \}\}/);
});

it('[R-PRV-033] the tool takes the confirm text from the environment, defaults to refusing, and the purge refuses a project marked production', () => {
  const cli = readFileSync(new URL('../trial-org/cli.ts', import.meta.url), 'utf8');
  expect(cli).toContain("env['CONFIRM'] ?? ''");
  expect(cli).toContain('productionRefusals(guardEnv)');
});

it('[R-SEC-066] the staging check refuses a build that points at another project or turns Microsoft sign-in on', () => {
  const check = readFileSync(
    new URL('../../apps/web/scripts/check-staging.ts', import.meta.url),
    'utf8',
  );
  expect(check).toContain('functionsUrlProblems');
  expect(check).toContain('rewriteProblems');
  expect(check).toContain('VITE_MICROSOFT_SIGNIN');
});

it('[R-SEC-067] workflows pass the trial tenant ID only as an environment variable, never inside a shell script', () => {
  for (const name of ['deploy-staging.yml', 'trial-admin.yml']) {
    const uses = code(name)
      .split('\n')
      .filter((l) => /vars\.TRIAL(_REHEARSAL)?_TENANT_ID/.test(l));
    expect(uses.length, name).toBeGreaterThan(0);
    for (const line of uses) expect(line, name).toMatch(/^\s+TRIAL(_REHEARSAL)?_TENANT_ID: \$\{\{/);
  }
});
