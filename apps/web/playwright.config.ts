import { defineConfig } from '@playwright/test';
import { MOCK_NOW } from './e2e/mock-now';

export default defineConfig({
  testDir: './e2e',
  reporter: [['list'], ['json', { outputFile: '../../reports/playwright.json' }]],
  use: { baseURL: 'http://localhost:4173' },
  webServer: {
    command: 'pnpm build && pnpm preview',
    url: 'http://localhost:4173',
    reuseExistingServer: false,
    env: { VITE_MOCK_NOW: String(MOCK_NOW) },
  },
});
