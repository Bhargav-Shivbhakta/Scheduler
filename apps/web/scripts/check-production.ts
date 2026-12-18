import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import legal from '../src/legal-config.json';
import { productionProblems } from '../src/production-gate';

/**
 * Run in CI after `VITE_API_MODE=http vite build`. Exits 1 and says why when the build in
 * `dist/` holds mock code. With `--release` (a tag build) it also exits 1 while `legal.draft` is
 * true or an operator detail is a placeholder: it fails until Legal and the CEO supply the real
 * details, or the owner list's check date (`OWNER_LIST_VERIFIED`) is missing.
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

function proof(): unknown {
  try {
    return JSON.parse(process.env['OWNER_LIST_PROOF'] ?? '');
  } catch {
    return undefined;
  }
}

const result = productionProblems({
  ownerListProof: proof(),
  legal,
  files: read(process.argv.slice(2).find((a) => !a.startsWith('-')) ?? 'dist'),
  env: process.env,
});
// On a release (tag) the legal problems are fatal; on an ordinary branch build they are listed.
const release = process.argv.includes('--release');
for (const p of result.build) console.error(`production check: ${p}`);
for (const p of [...result.legal, ...result.ownerList, ...result.contact])
  console.error(`production check (blocks go-live): ${p}`);
const blocked = result.legal.length + result.ownerList.length + result.contact.length > 0;
if (result.build.length > 0 || (release && blocked)) process.exit(1);
console.log(!blocked ? 'production check: ok' : 'production check: build ok, go-live blocked');
