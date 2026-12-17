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

const ENV = { VITE_API_MODE: 'http', VITE_UNIVERSITY_NAME: 'Real State University' };

it('[R-SEC-060] a production build (VITE_API_MODE=http) holds no mock sign-in or device token', () => {
  const files = build('http');
  expect(Object.keys(files).some((f) => f.endsWith('.js'))).toBe(true);
  const result = productionProblems({ legal: legalConfig, files, env: ENV });
  expect(result.build).toEqual([]);
  // Until T2-017 the sign-in is the stand-in, and a release must say so (H1).
  expect(result.legal.some((p) => p.includes('unconfigured sign-in'))).toBe(true);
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

/** Runs the release check the way `firebase deploy` does, on a finished production build. */
function release(dir: string, university: string, extra: string[] = []) {
  try {
    execFileSync('npx', ['tsx', 'scripts/check-production.ts', dir, ...extra], {
      cwd: ROOT,
      env: { ...process.env, ...ENV, VITE_UNIVERSITY_NAME: university },
      stdio: 'pipe',
    });
    return { code: 0, text: '' };
  } catch (e) {
    const failed = e as { status: number; stderr: Buffer };
    return { code: failed.status, text: failed.stderr.toString() };
  }
}

it('[R-SEC-060] --release fails with the stand-in university name CI used to fall back to', () => {
  build('http');
  const dir = made[made.length - 1] ?? '';
  const fallback = release(dir, 'Example University', ['--release']);
  expect(fallback.code).toBe(1);
  expect(fallback.text).toContain('VITE_UNIVERSITY_NAME is empty or a placeholder');
  expect(release(dir, '', ['--release']).text).toContain('VITE_UNIVERSITY_NAME is empty');
  // A real name clears that problem (the draft flag and operator placeholders still block).
  const real = release(dir, 'Real State University', ['--release']);
  expect(real.code).toBe(1);
  expect(real.text).not.toContain('VITE_UNIVERSITY_NAME');
  expect(real.text).toContain('legal.draft is true');
}, 120_000);

it('[R-SEC-060] without --release the same build only lists what blocks go-live', () => {
  build('http');
  const dir = made[made.length - 1] ?? '';
  const branch = release(dir, 'Example University');
  expect(branch.code).toBe(0);
}, 120_000);
