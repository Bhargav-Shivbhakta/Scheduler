import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

const read = (path: string): string =>
  readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
const GATE = 'pnpm --filter @scheduler/web check:production -- --release';
const CONFIGS = ['firebase.json', 'platform/firebase/firebase.json'];

it('[R-SEC-060] every Firebase config that can deploy hosting runs the release gate first', () => {
  for (const path of CONFIGS) {
    const config = JSON.parse(read(path)) as { hosting?: { predeploy?: string[] } };
    if (config.hosting === undefined) continue;
    expect(config.hosting.predeploy, path).toContain(GATE);
  }
});

it('[R-SEC-060] the platform deploy script never deploys hosting', () => {
  const script = read('tools/deploy/deploy.sh');
  expect(script).toContain('--only firestore,storage,functions');
  expect(script).not.toMatch(/--only[^\n]*hosting/);
});
