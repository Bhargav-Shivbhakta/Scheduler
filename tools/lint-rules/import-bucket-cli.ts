import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { bucketProblems } from './import-bucket';
import type { BucketFacts } from './import-bucket';

const CONFIG = new URL('../../platform/firebase/import-bucket.json', import.meta.url);

/** `--dry-run` checks the committed config; `--bucket NAME` checks the live bucket through gcloud. */
export function loadFacts(args: readonly string[]): BucketFacts {
  const at = args.indexOf('--bucket');
  if (args.includes('--dry-run') || at < 0) return JSON.parse(readFileSync(CONFIG, 'utf8'));
  const name = args[at + 1] ?? '';
  if (!/^[a-z0-9][a-z0-9._-]{2,221}$/.test(name)) throw new Error('Give a bucket name.');
  const run = spawnSync(
    'gcloud',
    ['storage', 'buckets', 'describe', `gs://${name}`, '--raw', '--format=json'],
    { encoding: 'utf8' },
  );
  if (run.status !== 0) throw new Error('Could not read the bucket.');
  return JSON.parse(run.stdout);
}

const problems = bucketProblems(loadFacts(process.argv.slice(2)));
for (const p of problems) console.error(`import bucket: ${p}`);
if (problems.length > 0) process.exit(1);
console.log('import bucket: ok');
