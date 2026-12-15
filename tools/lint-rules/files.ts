import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { RepoFile } from './types';

const MAX_TEXT_BYTES = 2_000_000;
const SKIP_DIRS = ['node_modules/', 'dist/', 'coverage/', 'reports/', '.tsbuild/', '.git/'];

/** Tracked and untracked-but-not-ignored files, so ignored secrets never block a local run. */
export function listRepoPaths(root: string): string[] {
  const out = execFileSync('git', ['ls-files', '-co', '--exclude-standard', '-z'], {
    cwd: root,
    maxBuffer: 256 * 1024 * 1024,
  });
  return out
    .toString('utf8')
    .split('\0')
    .filter((p) => p !== '' && !SKIP_DIRS.some((d) => p.startsWith(d) || p.includes(`/${d}`)));
}

export function loadRepoFile(root: string, path: string): RepoFile {
  let buf: Buffer;
  try {
    buf = readFileSync(join(root, path));
  } catch {
    return { path, text: null };
  }
  if (buf.length > MAX_TEXT_BYTES || buf.includes(0)) return { path, text: null };
  return { path, text: buf.toString('utf8') };
}

export function loadRepoFiles(root: string): RepoFile[] {
  return listRepoPaths(root).map((p) => loadRepoFile(root, p));
}
