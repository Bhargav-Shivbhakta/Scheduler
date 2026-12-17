import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import legal from '../src/legal-config.json';
import { productionProblems } from '../src/production-gate';

/**
 * Run in CI after `VITE_API_MODE=http vite build`. Exits 1 and says why when the build in
 * `dist/` holds mock code. With `--release` (a tag build) it also exits 1 while `legal.draft` is
 * true or an operator detail is a placeholder: it fails until Legal and the CEO supply the real
 * details.
 */
function read(dir: string, out: Record<string, string> = {}): Record<string, string> {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) read(path, out);
    else if (/\.(js|html|css|webmanifest|json|map)$/.test(name))
      out[path] = readFileSync(path, 'utf8');
  }
  return out;
}

const result = productionProblems({
  legal,
  files: read(process.argv.find((a) => !a.startsWith('-') && a.includes('dist')) ?? 'dist'),
  env: process.env,
});
// On a release (tag) the legal problems are fatal; on an ordinary branch build they are listed.
const release = process.argv.includes('--release');
for (const p of result.build) console.error(`production check: ${p}`);
for (const p of result.legal) console.error(`production check (blocks go-live): ${p}`);
if (result.build.length > 0 || (release && result.legal.length > 0)) process.exit(1);
console.log(
  result.legal.length === 0
    ? 'production check: ok'
    : 'production check: build ok, go-live blocked',
);
