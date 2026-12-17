import { expect, test } from '@playwright/test';
import { findLayoutProblems, smallTargets, VIEWPORTS } from './layout-checks';
import { openApp } from './helpers';
import { SCREENS, showScreen } from './screens';

for (const vp of VIEWPORTS) {
  test(`[R-UX-027][R-UX-028][R-UX-029][R-UX-030][R-A11Y-008] no horizontal scroll or clipped text on every screen at ${vp.name}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: vp.width, height: vp.height });
    await openApp(page, '/exams');
    for (const screen of SCREENS) {
      await showScreen(page, screen);
      expect(await findLayoutProblems(page), screen.name).toEqual([]);
    }
  });
}

test('[R-UX-029] the flip phone shows every action: tab bar, claim, check-in and drop all fit 240 px', async ({
  page,
}) => {
  await page.setViewportSize({ width: 240, height: 320 });
  await openApp(page, '/exams');
  await expect(page.getByRole('navigation', { name: 'Main menu' })).toBeVisible();
  await expect(page.getByRole('button', { name: /^Claim a spot in Midterm 2/ })).toBeVisible();
  const widths = await page.evaluate(() =>
    Array.from(document.querySelectorAll('button, a[href]'))
      .map((e) => e.getBoundingClientRect())
      .filter((r) => r.width > 0)
      .map((r) => r.right),
  );
  expect(Math.max(...widths)).toBeLessThanOrEqual(240);
});

test('[R-A11Y-013] reflows at 320 CSS px without loss of content', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await openApp(page, '/exams');
  await expect(page.getByText('Midterm 2, CS 160')).toBeVisible();
  await expect(page.getByRole('button', { name: /^Claim a spot in Midterm 2/ })).toBeVisible();
  expect(await findLayoutProblems(page)).toEqual([]);
});

test('reduced motion turns every transition off', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openApp(page, '/exams');
  const durations = await page.evaluate(() =>
    Array.from(document.querySelectorAll('*')).map((e) => getComputedStyle(e).transitionDuration),
  );
  expect(durations.every((d) => d.split(',').every((x) => parseFloat(x) === 0))).toBe(true);
});

for (const width of [240, 390, 1366]) {
  test(`[R-UX-023] every button, link and field is at least 44 px on every screen at ${width} px wide`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 800 });
    await openApp(page, '/exams');
    for (const screen of SCREENS) {
      await showScreen(page, screen);
      expect(await smallTargets(page, 44), screen.name).toEqual([]);
    }
  });
}
