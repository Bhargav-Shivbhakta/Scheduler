import { expect, test } from '@playwright/test';
import { axeViolations, findLayoutProblems, smallTargets, VIEWPORTS } from './layout-checks';
import { openApp } from './helpers';
import { ALL_STATES, SCREENS, showScreen } from './screens';

// Each test visits every screen and runs axe on each, so it needs more than the default 30 s.
test.describe.configure({ timeout: 300_000 });

const THEMES = ['light', 'dark', 'sdsu-light', 'sdsu-dark'] as const;

for (const theme of THEMES) {
  test(`[R-A11Y-001] no WCAG 2.1 AA violations on any screen in the ${theme} theme`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await openApp(page, '/exams', ALL_STATES);
    await page.evaluate((t) => {
      document.documentElement.dataset['theme'] = t;
    }, theme);
    for (const screen of SCREENS) {
      await showScreen(page, screen);
      expect(await axeViolations(page), `${screen.name} in ${theme}`).toEqual([]);
    }
  });
}

for (const vp of VIEWPORTS) {
  test(`[R-UX-027][R-UX-028][R-UX-029][R-UX-030][R-A11Y-013] no overflow, clipped text or axe violations at ${vp.name}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: vp.width, height: vp.height });
    await openApp(page, '/exams', ALL_STATES);
    for (const screen of SCREENS) {
      await showScreen(page, screen);
      expect(await findLayoutProblems(page), `${screen.name} layout`).toEqual([]);
      expect(await axeViolations(page), `${screen.name} axe`).toEqual([]);
    }
  });

  test(`[R-UX-023] every interactive target is at least 44 px at ${vp.name}`, async ({ page }) => {
    await page.setViewportSize({ width: vp.width, height: vp.height });
    await openApp(page, '/exams', ALL_STATES);
    for (const screen of SCREENS) {
      await showScreen(page, screen);
      expect(await smallTargets(page, 44), `${screen.name} targets`).toEqual([]);
    }
  });
}

test('[R-A11Y-014] 200% zoom at 1280 width has no clipping, overflow or violations on any screen', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await openApp(page, '/exams', ALL_STATES);
  await page.evaluate(() => {
    document.documentElement.style.zoom = '2';
  });
  for (const screen of SCREENS) {
    await showScreen(page, screen);
    expect(await findLayoutProblems(page), screen.name).toEqual([]);
    expect(await axeViolations(page), screen.name).toEqual([]);
  }
});
