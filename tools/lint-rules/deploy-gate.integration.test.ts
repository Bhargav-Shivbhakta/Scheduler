import { execFileSync, spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
// @ts-expect-error the guard is a plain .mjs script with no types
import { main, targetDecision } from '../deploy/require-target.mjs';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const SCRIPT = `${ROOT}tools/deploy/require-target.mjs`;

describe('the predeploy target guard', () => {
  it('[R-SEC-066] a staging target passes with no release gate, and every other target must pass it', () => {
    let gates = 0;
    const gate = () => void (gates += 1);
    expect(main({ GCLOUD_PROJECT: 'scheduler-9f248' }, gate)).toBe(0);
    expect(gates).toBe(0);
    for (const project of ['scheduler-prod', 'scheduler-9f248-x', ' ', '', undefined]) {
      expect(targetDecision(project)).toBe('release-gate');
      expect(main({ GCLOUD_PROJECT: project }, gate)).toBe(0);
    }
    expect(gates).toBe(5);
  });

  it('[R-SEC-066] a failing release gate fails the deploy (fail closed), and an unreadable target counts as not staging', () => {
    const fail = () => {
      throw new Error('legal.draft is true');
    };
    expect(main({ GCLOUD_PROJECT: 'scheduler-prod' }, fail)).toBe(1);
    expect(main({}, fail)).toBe(1);
    expect(main({ GOOGLE_CLOUD_PROJECT: 'scheduler-9f248' }, fail)).toBe(0);
  });

  it('[R-SEC-066] run as the Firebase CLI would, a non-staging target exits non-zero while the legal notices are drafts', () => {
    const result = spawnSync('node', [SCRIPT], {
      cwd: ROOT,
      env: { ...process.env, GCLOUD_PROJECT: 'scheduler-prod', PATH: process.env['PATH'] },
      encoding: 'utf8',
      timeout: 110_000,
    });
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('production release gate failed');
    expect(
      execFileSync('node', [SCRIPT], {
        cwd: ROOT,
        env: { PATH: process.env['PATH'] ?? '', GCLOUD_PROJECT: 'scheduler-9f248' },
      }).length,
    ).toBe(0);
  }, 120_000);
});

describe('the staging workflow', () => {
  const text = readFileSync(`${ROOT}.github/workflows/deploy-staging.yml`, 'utf8');
  it('[R-SEC-066] [R-SEC-067] runs CI first, in the staging environment, with the federated identity and no stored key', () => {
    expect(text).toMatch(/needs: ci/);
    expect(text).toMatch(/environment: staging/);
    expect(text).toMatch(/if: github\.ref == 'refs\/heads\/main'/);
    expect(text).toContain('google-github-actions/auth@');
    expect(text).not.toMatch(/credentials_json|FIREBASE_TOKEN|secrets\./);
  });
});
