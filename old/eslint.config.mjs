import { readdirSync } from 'node:fs';
import js from '@eslint/js';
import prettier from 'eslint-config-prettier';
import importPlugin from 'eslint-plugin-import';
import globals from 'globals';
import tseslint from 'typescript-eslint';

const engines = readdirSync('engines', { withFileTypes: true })
  .filter((d) => d.isDirectory() && d.name !== 'node_modules')
  .map((d) => d.name);

/**
 * Apps (composition roots: apps/web, apps/functions) may import packs, engines and platform.
 * Packs import engines only; engines import platform only; platform imports nothing of ours.
 * Only engines/<x>/index.ts is public.
 */
const zones = [
  {
    target: './engines',
    from: ['./packs', './apps'],
    message: 'Engines never import packs or the app shell (R-CODE-007).',
  },
  {
    target: './packs',
    from: ['./apps', './platform'],
    message: 'Packs import engines only (R-CODE-006).',
  },
  {
    target: './platform',
    from: ['./engines', './packs', './apps'],
    message: 'Platform imports nothing of ours; apps are the composition root (R-CODE-006).',
  },
  {
    // @rule R-NOT-033
    target: engines.filter((o) => o !== 'notifications').map((o) => `./engines/${o}`),
    from: './engines/notifications',
    message: 'No engine depends on Notifications; it only consumes their events (R-NOT-033).',
  },
  ...engines.map((name) => ({
    target: [
      './apps',
      './packs',
      './platform',
      './tools',
      ...engines.filter((o) => o !== name).map((o) => `./engines/${o}`),
    ],
    from: `./engines/${name}`,
    except: ['./index.ts'],
    message: `Import engines/${name} only through its index.ts (R-CODE-008).`,
  })),
];

/** The same direction rules as `zones`, for imports by workspace package name. */
const deepEngine = {
  group: ['@scheduler/engine-*/*'],
  message: 'Import engines only through their index.ts (R-CODE-008).',
};
const byName = (files, groups, message) => ({
  files,
  rules: {
    'no-restricted-imports': [
      'error',
      { patterns: groups.length > 0 ? [deepEngine, { group: groups, message }] : [deepEngine] },
    ],
  },
});

export default tseslint.config(
  {
    ignores: [
      '**/node_modules/**',
      '**/dist/**',
      '**/.tsbuild/**',
      '**/coverage/**',
      'reports/**',
      'design-system/**',
      'docs/**',
      'playwright-report/**',
      'test-results/**',
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.strict,
  {
    files: ['**/*.{ts,tsx,js,mjs}'],
    languageOptions: { globals: { ...globals.node, ...globals.browser } },
    plugins: { import: importPlugin },
    settings: { 'import/resolver': { node: { extensions: ['.ts', '.tsx', '.js', '.mjs'] } } },
    rules: {
      // @rule R-CODE-001
      'max-lines': ['error', { max: 200 }],
      // @rule R-CODE-002
      'max-lines-per-function': ['error', { max: 40, skipBlankLines: true, skipComments: true }],
      'import/no-restricted-paths': ['error', { zones }],
      '@typescript-eslint/consistent-type-imports': 'error',
    },
  },
  byName(['**/*.{ts,tsx,js,mjs}'], [], 'Import engines only through their index.ts (R-CODE-008).'),
  {
    files: ['engines/**'],
    ignores: ['engines/notifications/**'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            deepEngine,
            {
              group: ['@scheduler/engine-notifications'],
              message: 'No engine depends on Notifications (R-NOT-033).',
            },
            {
              group: ['@scheduler/pack-*', '@scheduler/web', '@scheduler/functions'],
              message: 'Engines never import packs or apps (R-CODE-007).',
            },
          ],
        },
      ],
    },
  },
  byName(
    ['engines/notifications/**'],
    ['@scheduler/pack-*', '@scheduler/web', '@scheduler/functions'],
    'Engines never import packs or apps (R-CODE-007).',
  ),
  byName(
    ['packs/**'],
    ['@scheduler/web', '@scheduler/functions', '@scheduler/platform-*'],
    'Packs import engines only (R-CODE-006).',
  ),
  byName(['platform/**'], ['@scheduler/*'], 'Platform imports nothing of ours (R-CODE-006).'),
  prettier,
);
