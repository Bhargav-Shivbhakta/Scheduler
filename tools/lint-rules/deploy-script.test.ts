import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

const script = readFileSync(new URL('../deploy/deploy.sh', import.meta.url), 'utf8');

it('[R-IMP-014] the deploy script cannot run without a bucket name, and checks the live bucket before deploying', () => {
  expect(script).toContain('set -euo pipefail');
  expect(script).toContain(': "${IMPORT_BUCKET:?');
  const check = script.indexOf('deploy:check-import-bucket --bucket "$IMPORT_BUCKET"');
  expect(check).toBeGreaterThan(0);
  expect(check).toBeLessThan(script.indexOf('firebase deploy'));
  expect(script).not.toContain('--dry-run');
});
