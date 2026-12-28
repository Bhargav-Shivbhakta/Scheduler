import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { loadDesign, notOnMap, render } from './map';

const root = process.cwd();
const design = loadDesign(root);
const real = execFileSync('git', ['ls-files', '-co', '--exclude-standard'], { encoding: 'utf8', maxBuffer: 1 << 26 }).split('\n').filter((p) => p !== '' && !p.startsWith('old/'));
const strangers = notOnMap(real, design.files);
const text = render(design, new Set(real));
const same = readFileSync('docs/files.md', { encoding: 'utf8', flag: 'a+' }) === text;

if (process.argv.includes('--check')) {
  for (const p of strangers) console.log(`${p} is not on the map. Add it to docs/architecture/files.js`);
  if (!same) console.log('docs/files.md is old. Run: pnpm map');
  if (strangers.length === 0 && same) console.log(`The map is right: ${design.files.length} files planned`);
  process.exitCode = strangers.length === 0 && same ? 0 : 1;
} else {
  writeFileSync('docs/files.md', text);
  console.log(`docs/files.md written, ${design.files.length} files`);
}
