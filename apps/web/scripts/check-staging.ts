import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import legal from '../src/legal-config.json';
import { productionProblems } from '../src/production-gate';
import {
  functionsUrlProblems,
  headerProblems,
  rewriteProblems,
  type HostingConfig,
} from '../src/staging-gate';

/**
 * Staging build for the `trial` Hosting channel (deploy/trial/firebase.json). It is the real
 * back-end build (`VITE_API_MODE=http`): no mock code may be in `dist/`, and the draft banner must
 * still show, so nobody mistakes the trial for the live product (R-SEC-066). Unlike the release
 * check it does not fail on draft legal text; the trial is a draft.
 */
function text(dir: string, out: Record<string, string> = {}): Record<string, string> {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) text(path, out);
    else if (/\.(js|html|css|webmanifest|json|map)$/.test(name))
      out[path] = readFileSync(path, 'utf8');
  }
  return out;
}

const files = text(process.argv.at(-1) ?? 'dist');
const problems = [...productionProblems({ legal, files, env: process.env }).build];
if (!legal.draft)
  problems.push('legal.draft is false: the staging build must carry the draft banner');
if (!Object.values(files).some((f) => f.includes('Draft — not for use with real data')))
  problems.push('draft banner missing');
// The build must point at the staging project, and "Sign in with Microsoft" stays off (TR-8)
// until SDSU IT's written approval is a decision row.
// Calls go to `/api` on the same origin (Hosting rewrites to the functions), so the `Date` header
// is readable (P-56). A cross-origin functions address is refused, and every `/api` rewrite of the
// main config must be in the trial config.
const hosting = (rel: string) =>
  JSON.parse(readFileSync(fileURLToPath(new URL(rel, import.meta.url)), 'utf8')) as HostingConfig;
problems.push(...functionsUrlProblems(process.env['VITE_FUNCTIONS_URL']));
problems.push(
  ...rewriteProblems(
    hosting('../../../firebase.json'),
    hosting('../../../deploy/trial/firebase.json'),
  ),
);
problems.push(
  ...headerProblems(
    hosting('../../../firebase.json'),
    hosting('../../../deploy/trial/firebase.json'),
  ),
);
const microsoft = process.env['VITE_MICROSOFT_SIGNIN'] ?? '';
if (microsoft !== '' && microsoft !== '0') problems.push('VITE_MICROSOFT_SIGNIN must be off');
for (const p of problems) console.error(`staging check: ${p}`);
if (problems.length > 0) process.exit(1);
console.log('staging check: ok (real back end, no mock code, draft banner shown)');
