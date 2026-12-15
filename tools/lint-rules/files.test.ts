import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { listRepoPaths, loadRepoFile, loadRepoFiles } from './files';

function makeRepo(): string {
  const dir = mkdtempSync(join(tmpdir(), 'lint-rules-'));
  execFileSync('git', ['init', '-q'], { cwd: dir });
  writeFileSync(join(dir, '.gitignore'), 'ignored.txt\n');
  writeFileSync(join(dir, 'a.txt'), 'hello');
  writeFileSync(join(dir, 'ignored.txt'), 'secret');
  writeFileSync(join(dir, 'bin.dat'), Buffer.from([1, 0, 2]));
  mkdirSync(join(dir, 'node_modules'));
  writeFileSync(join(dir, 'node_modules', 'x.js'), 'x');
  return dir;
}

it('lists non-ignored files and reads text, treating binaries as null', () => {
  const dir = makeRepo();
  expect(listRepoPaths(dir).sort()).toEqual(['.gitignore', 'a.txt', 'bin.dat']);
  expect(loadRepoFile(dir, 'a.txt').text).toBe('hello');
  expect(loadRepoFile(dir, 'bin.dat').text).toBeNull();
  expect(loadRepoFile(dir, 'missing.txt').text).toBeNull();
  expect(loadRepoFiles(dir)).toHaveLength(3);
});
