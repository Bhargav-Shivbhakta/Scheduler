import { expect, test } from '@playwright/test';
import { axeViolations, findLayoutProblems, smallTargets, VIEWPORTS } from './layout-checks';
import { GROUPS, openGroup, showCase } from './admin-screens';

// Each test visits every screen of one kind of person and runs the checks on each.
test.describe.configure({ timeout: 300_000 });

const THEMES = ['light', 'dark', 'sdsu-light', 'sdsu-dark'] as const;

for (const group of GROUPS) {
  for (const theme of THEMES) {
    test(`[R-A11Y-001][R-UX-084] ${group.name}: no WCAG 2.1 AA violations on any screen in the ${theme} theme`, async ({
      page,
    }) => {
      await page.setViewportSize({ width: 390, height: 844 });
      await openGroup(page, group);
      await page.evaluate((t) => {
        document.documentElement.dataset['theme'] = t;
      }, theme);
      for (const c of group.cases) {
        await showCase(page, group, c);
        expect(await axeViolations(page), `${c.name} in ${theme}`).toEqual([]);
      }
    });
  }

  for (const vp of VIEWPORTS) {
    test(`[R-UX-085][R-UX-027][R-UX-028][R-UX-029][R-UX-030][R-A11Y-013] ${group.name}: no overflow, clipped text or axe violations at ${vp.name}`, async ({
      page,
    }) => {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await openGroup(page, group);
      for (const c of group.cases) {
        await showCase(page, group, c);
        expect(await findLayoutProblems(page), `${c.name} layout`).toEqual([]);
        expect(await axeViolations(page), `${c.name} axe`).toEqual([]);
      }
    });

    test(`[R-UX-085][R-UX-023] ${group.name}: every interactive target is at least 44 px at ${vp.name}`, async ({
      page,
    }) => {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await openGroup(page, group);
      for (const c of group.cases) {
        await showCase(page, group, c);
        expect(await smallTargets(page, 44), `${c.name} targets`).toEqual([]);
      }
    });
  }

  test(`[R-UX-085][R-A11Y-014] ${group.name}: 200% zoom at 1280 width has no clipping, overflow or violations on any screen`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await openGroup(page, group);
    await page.evaluate(() => {
      document.documentElement.style.zoom = '2';
    });
    for (const c of group.cases) {
      await showCase(page, group, c);
      expect(await findLayoutProblems(page), c.name).toEqual([]);
      expect(await axeViolations(page), c.name).toEqual([]);
    }
  });
}
