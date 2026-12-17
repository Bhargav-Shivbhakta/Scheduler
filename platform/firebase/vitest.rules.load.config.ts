import { defineConfig } from 'vitest/config';

// Runs only the 60-worker emulator race under the Firestore emulator: `pnpm test:rules:load`.
// Kept out of vitest.rules.config.ts so the normal rules-tests job stays fast; the load-race CI job runs it.
export default defineConfig({
  root: new URL('../..', import.meta.url).pathname,
  test: {
    fileParallelism: false,
    include: ['apps/functions/src/**/*.emulator.load.test.ts'],
    testTimeout: 900_000,
    reporters: ['default', 'json'],
    outputFile: { json: 'reports/vitest-load.json' },
  },
});
