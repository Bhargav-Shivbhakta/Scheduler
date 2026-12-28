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

/** The keys of the first `env:` block of a job (two-space job, six-space keys). */
function jobEnv(file: string, job: string): string[] {
  const text = code(file);
  const start = text.indexOf(`\n  ${job}:`);
  expect(start, `${file} has job ${job}`).toBeGreaterThan(-1);
  const rest = text.slice(start + 1);
  const next = rest.slice(1).search(/\n {2}[\w-]+:\n/);
  const body = next === -1 ? rest : rest.slice(0, next + 1);
  const env = body.match(/\n {4}env:\n((?: {6}\S.*\n)+)/);
  return [...(env?.[1] ?? '').matchAll(/^ {6}([A-Z_]+):/gm)].map((m) => m[1] as string);
}

it('[R-ACC-027] the production deploy job gives its predeploy release check every variable the build job gives it, signs in with Workload Identity, and holds no token', () => {
  const build = jobEnv('web-production.yml', 'web-production');
  const deploy = jobEnv('deploy-web.yml', 'deploy');
  const gate = [
    'OWNER_LIST_PROOF',
    'RELEASE_PROJECT_ID',
    'PRIVACY_CONTACT',
    'VITE_PRIVACY_CONTACT',
    'VITE_FIREBASE_API_KEY',
    'VITE_FIREBASE_AUTH_DOMAIN',
    'VITE_FIREBASE_PROJECT_ID',
    'VITE_APPCHECK_SITE_KEY',
    'VITE_UNIVERSITY_NAME',
  ];
  expect(build.length).toBeGreaterThan(8);
  for (const key of [...gate, ...build]) expect(deploy, key).toContain(key);
  const text = code('deploy-web.yml');
  expect(text).toContain('OWNER_LIST_PROOF: ${{ needs.owner-list-verify.outputs.proof }}');
  expect(text).toMatch(/deploy:\n\s+needs: \[owner-list-verify, web-production\]/);
  expect(text).not.toMatch(/FIREBASE_TOKEN|--token/);
  expect(text.match(/google-github-actions\/auth@[0-9a-f]{40}\s/g)).toHaveLength(2);
});

it('[R-SEC-060] every job that signs in with Workload Identity can get an OIDC token', () => {
  for (const name of readdirSync(DIR).filter((n) => n.endsWith('.yml'))) {
    const jobs = code(name).split(/\n(?= {2}[\w-]+:\n)/);
    for (const job of jobs.filter((j) => j.includes('google-github-actions/auth@')))
      expect(job, `${name}: ${job.split('\n')[0]}`).toMatch(/permissions:[\s\S]*?id-token: write/);
  }
});
