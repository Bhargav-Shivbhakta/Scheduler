import { expect, test } from '@playwright/test';
import { expectLayoutAndAxeClean, VIEWPORTS } from './layout-checks';

for (const vp of VIEWPORTS) {
  test(`[R-A11Y-008] no overflow, no clipped text and no axe violations at ${vp.name}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: vp.width, height: vp.height });
    await page.goto('/');
    await expect(page.getByRole('heading', { name: 'Scheduler' })).toBeVisible();
    await expectLayoutAndAxeClean(page);
  });
}

test('[R-A11Y-008] 200% zoom at 1280 width reflows without overflow or axe violations', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/');
  await page.evaluate(() => {
    document.documentElement.style.zoom = '2';
  });
  await expectLayoutAndAxeClean(page);
});
