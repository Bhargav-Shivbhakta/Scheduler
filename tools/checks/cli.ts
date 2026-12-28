import { execFileSync } from 'node:child_process';
import { readFileSync, statSync } from 'node:fs';
import { findOpenRules } from './blocks';
import { findBadImports } from './borders';
import { findCopies } from './copies';
import { findOwnLooks } from './library';
import { findSchoolWords } from './words';
import { findSecrets } from './secrets';
import { findTooLong } from './size';
import { findFacultyIds } from './staff-numbers';
import type { RepoFile, Violation } from './types';

/** Old code, the mockup and the design page are not part of the app. They are still checked for secrets. */
const NOT_APP = /^docs\/(mockup|architecture)\//;
/** The checks' own examples hold bad lines on purpose. */
const EXAMPLES = /^tools\/(checks|rule-inspector)\/.*(\.test\.ts|\.fixture|fixtures\/.*)$/;

export function checkFile(file: RepoFile): Violation[] {
  if (file.path.startsWith('old/')) return [];
  if (EXAMPLES.test(file.path)) return findTooLong(file);
  if (/\/lib\//.test(file.path) && NOT_APP.test(file.path)) return [];
  const safe = [...findSecrets(file), ...findFacultyIds(file)];
  return NOT_APP.test(file.path) ? safe : [...safe, ...findTooLong(file), ...findBadImports(file), ...findSchoolWords(file), ...findOwnLooks(file)];
}

function load(path: string): RepoFile {
  const binary = /\.(jpg|jpeg|png|woff2|ico|pdf|zip)$/i.test(path) || statSync(path).size > 5_000_000;
  return { path, text: binary ? null : readFileSync(path, 'utf8') };
}

export function run(): Violation[] {
  const paths = execFileSync('git', ['ls-files', '-co', '--exclude-standard'], { encoding: 'utf8', maxBuffer: 1 << 26 }).split('\n').filter((p) => p !== '' && !p.startsWith('old/'));
  if (paths.length === 0) throw new Error('No files found. Run this inside the repository');
  const files = paths.map(load);
  return [...files.flatMap(checkFile), ...findCopies(files), ...findOpenRules(readFileSync('docs/rules/rules.yaml', 'utf8'), readFileSync('docs/team/blocks.json', 'utf8'))];
}

if (process.argv[1]?.endsWith('checks/cli.ts')) {
  const found = run();
  for (const v of found) console.log(`${v.file}:${v.line} [${v.check}] ${v.message}`);
  console.log(found.length === 0 ? 'All checks pass' : `${found.length} problems`);
  process.exitCode = found.length === 0 ? 0 : 1;
}
