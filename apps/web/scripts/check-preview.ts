import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { MOCK_MARKERS } from '../src/production-gate';

/**
 * Preview builds only (deploy/preview/firebase.json). A preview is the mock app with made-up
 * data, published to a Firebase Hosting preview channel, never the live site. This exits 1 unless
 * the build in `dist/` really is the mock build (so it can hold no real data and no real sign-in)
 * and shows the draft banner.
 */
function text(dir: string): string {
  let out = '';
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) out += text(path);
    else if (/\.(js|html)$/.test(name)) out += readFileSync(path, 'utf8');
  }
  return out;
}

const all = text(process.argv.at(-1) ?? 'dist');
const problems: string[] = [];
if (!MOCK_MARKERS.some((m) => all.includes(m))) problems.push('not the mock build');
if (!all.includes('Draft — not for use with real data')) problems.push('draft banner missing');
for (const p of problems) console.error(`preview check: ${p}`);
if (problems.length > 0) process.exit(1);
console.log('preview check: ok (mock build, draft banner shown)');
