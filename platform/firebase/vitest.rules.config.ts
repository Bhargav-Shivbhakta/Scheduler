import { defineConfig } from 'vitest/config';

// Runs only under the Firestore emulator: `pnpm test:rules` (CI-only if Java/emulator is missing).
export default defineConfig({
  root: new URL('../..', import.meta.url).pathname,
  test: {
    include: [
      'platform/firebase/rules-tests/**/*.test.ts',
      'apps/functions/src/**/*.emulator.*.test.ts',
    ],
    reporters: ['default', 'json'],
    outputFile: { json: 'reports/vitest-rules.json' },
  },
});
