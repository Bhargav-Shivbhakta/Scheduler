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
    env: {
      VITE_MOCK_NOW: String(MOCK_NOW),
      // The trial notice shows only with a real end date, operator and privacy contact (test values).
      VITE_TRIAL_ENDS: '2027-03-01T08:00:00.000Z',
      VITE_OPERATOR_NAME: 'Test Operator',
      VITE_PRIVACY_CONTACT: 'privacy@operator.example',
    },
  },
});
