import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['{apps,packs,engines,platform,tools}/**/*.test.{ts,tsx}'],
    exclude: [
      '**/node_modules/**',
      '**/dist/**',
      'platform/firebase/rules-tests/**',
      '**/*.emulator.*.test.ts',
    ],
    coverage: {
      provider: 'v8',
      include: ['engines/**/*.ts'],
      exclude: ['**/*.test.ts', '**/*.fakes.ts', '**/*.d.ts', '**/dist/**', '**/node_modules/**'],
      reporter: ['text-summary', 'json-summary'],
      reportsDirectory: 'coverage',
      thresholds: {
        'engines/**': { lines: 90, functions: 90, branches: 90, statements: 90 },
        'engines/rules/**': { lines: 100, functions: 100, branches: 100, statements: 100 },
        'engines/audit/**': { lines: 100, functions: 100, branches: 100, statements: 100 },
        'engines/calendar/**': { lines: 100, functions: 100, branches: 100, statements: 100 },
        'engines/hours/**': { lines: 100, functions: 100, branches: 100, statements: 100 },
        'engines/import/**': { lines: 100, functions: 100, branches: 100, statements: 100 },
        'engines/booking/**': { lines: 100, functions: 100, branches: 100, statements: 100 },
        'engines/notifications/**': { lines: 100, functions: 100, branches: 100, statements: 100 },
        'engines/attendance/**': { lines: 100, functions: 100, branches: 100, statements: 100 },
      },
    },
  },
});
