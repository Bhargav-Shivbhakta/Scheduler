// Predeploy guard for every Firebase config (functions, firestore, storage, hosting).
// A deploy to the staging project passes. A deploy to any other project, or one whose target
// cannot be read, must pass the production release gate (build and `check:production --release`).
// While legal.draft is true that gate fails, so production cannot be deployed at all (R-SEC-066).
import { execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const STAGING_PROJECTS = ['scheduler-9f248'];

/** What to do for a target project: pass straight through, or run the release gate first. */
export function targetDecision(project) {
  const id = typeof project === 'string' ? project.trim() : '';
  return STAGING_PROJECTS.includes(id) ? 'staging' : 'release-gate';
}

const root = fileURLToPath(new URL('../../', import.meta.url));

function releaseGate() {
  const run = (args) => execFileSync('pnpm', args, { cwd: root, stdio: 'inherit' });
  run(['--filter', '@scheduler/web', 'build:production']);
  run(['--filter', '@scheduler/web', 'check:production', '--', '--release']);
}

export function main(env = process.env, gate = releaseGate) {
  // The Firebase CLI sets GCLOUD_PROJECT for predeploy commands.
  const project = env.GCLOUD_PROJECT ?? env.GOOGLE_CLOUD_PROJECT ?? '';
  if (targetDecision(project) === 'staging') return 0;
  try {
    gate();
    return 0;
  } catch {
    console.error(
      'deploy target is not the staging project and the production release gate failed',
    );
    return 1;
  }
}

if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.exit(main());
}
