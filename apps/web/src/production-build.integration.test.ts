import { execFileSync } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, expect, it } from 'vitest';
import legalConfig from './legal-config.json';
import { productionProblems } from './production-gate';

const ROOT = new URL('..', import.meta.url).pathname;
const made: string[] = [];

function filesOf(dir: string, into: Record<string, string> = {}): Record<string, string> {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) filesOf(path, into);
    else if (/\.(js|html|css|webmanifest|json)$/.test(name))
      into[path] = readFileSync(path, 'utf8');
  }
  return into;
}

function build(mode: 'http' | 'mock'): Record<string, string> {
  const out = mkdtempSync(join(tmpdir(), `web-${mode}-`));
  made.push(out);
  execFileSync('npx', ['vite', 'build', '--outDir', out, '--emptyOutDir'], {
    cwd: ROOT,
    env: { ...process.env, VITE_API_MODE: mode },
    stdio: 'pipe',
  });
  return filesOf(out);
}

afterAll(() => made.forEach((d) => rmSync(d, { recursive: true, force: true })));

const ENV = { VITE_API_MODE: 'http', VITE_UNIVERSITY_NAME: 'Example University' };

it('[R-SEC-060] a production build (VITE_API_MODE=http) holds no mock sign-in or device token', () => {
  const files = build('http');
  expect(Object.keys(files).some((f) => f.endsWith('.js'))).toBe(true);
  const result = productionProblems({ legal: legalConfig, files, env: ENV });
  expect(result.build).toEqual([]);
}, 120_000);

it('[R-SEC-060] the same check does fail a build made with the mock wiring', () => {
  const files = build('mock');
  const result = productionProblems({
    legal: legalConfig,
    files,
    env: { ...ENV, VITE_API_MODE: 'mock' },
  });
  expect(result.build.some((p) => p.includes('mock-fcm-token'))).toBe(true);
  expect(result.build.some((p) => p.includes('not a production build'))).toBe(true);
}, 120_000);
