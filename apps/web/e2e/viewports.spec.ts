import { expect, test, type Page } from '@playwright/test';
import { expectLayoutAndAxeClean, VIEWPORTS } from './layout-checks';

async function openAt(page: Page, width: number, height: number): Promise<void> {
  await page.setViewportSize({ width, height });
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Scheduler' })).toBeVisible();
}

for (const vp of VIEWPORTS) {
  test(`[R-UX-027][R-UX-028][R-A11Y-008] no overflow, clipped text or axe violations at ${vp.name}`, async ({
    page,
  }) => {
    await openAt(page, vp.width, vp.height);
    await expectLayoutAndAxeClean(page);
  });
}

test('[R-UX-029] the 240x320 flip-phone viewport is supported', async ({ page }) => {
  await openAt(page, 240, 320);
  await expectLayoutAndAxeClean(page);
});

test('[R-A11Y-013] reflows at 320 CSS px without horizontal scrolling or lost content', async ({
  page,
}) => {
  await openAt(page, 320, 568);
  await expectLayoutAndAxeClean(page);
  await expect(page.getByText('Placeholder page.', { exact: false })).toBeVisible();
});

test('[R-A11Y-014][R-A11Y-008] 200% zoom at 1280 width has no clipping, overflow or axe violations', async ({
  page,
}) => {
  await openAt(page, 1280, 800);
  await page.evaluate(() => {
    document.documentElement.style.zoom = '2';
  });
  await expectLayoutAndAxeClean(page);
});
