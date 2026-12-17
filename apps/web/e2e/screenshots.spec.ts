import { test } from '@playwright/test';
import { openApp } from './helpers';
import { ALL_STATES, SCREENS, showScreen } from './screens';

// Not part of CI. `SCREENSHOTS=1 pnpm --filter @scheduler/web test:a11y -g screenshots` refreshes
// the pictures the CEO reviews in docs/screens/t3-001/. Dates move with the day the test runs.
const SIZES = [
  { name: 'phone-390x1200', width: 390, height: 1200 },
  { name: 'tablet-768x1024', width: 768, height: 1024 },
  { name: 'desktop-1366x768', width: 1366, height: 768 },
] as const;

const slug = (text: string): string => text.replace(/[^a-z0-9]+/gi, '-').toLowerCase();

for (const size of SIZES) {
  test(`screenshots at ${size.name}`, async ({ page }) => {
    test.skip(process.env['SCREENSHOTS'] !== '1', 'only when SCREENSHOTS=1');
    test.setTimeout(120_000);
    await page.setViewportSize({ width: size.width, height: size.height });
    await openApp(page, '/exams', ALL_STATES);
    for (const [index, screen] of SCREENS.entries()) {
      await showScreen(page, screen);
      const file = `${String(index + 1).padStart(2, '0')}-${slug(screen.name)}-${size.name}.png`;
      await page.screenshot({ path: `../../docs/screens/t3-001/${file}` });
    }
  });
}
