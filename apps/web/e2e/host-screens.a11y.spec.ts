import { expect, test, type Page } from '@playwright/test';
import {
  axeViolations,
  findLayoutProblems,
  smallTargets,
  VIEWPORTS,
  wrappedLabels,
} from './layout-checks';
import { goTo, S } from './helpers';
import { HOST_GROUPS, type HostScreen } from './host-screens';
import { openHost } from './host-helpers';

test.describe.configure({ timeout: 600_000 });

const THEMES = ['light', 'dark', 'sdsu-light', 'sdsu-dark'] as const;

/** Shows a screen the way a professor reaches it. State from earlier screens stays. */
async function show(page: Page, screen: HostScreen, first: boolean): Promise<void> {
  // The first screen is where sign-in lands (its pop-up shows only once per exam).
  if (!(first && screen.hash === '/host')) {
    await goTo(page, '/host/more');
    await goTo(page, screen.hash);
  }
  await expect(page.locator('h1')).toBeVisible();
  await expect(page.getByText(S.host.state.loading, { exact: true })).toHaveCount(0);
  await screen.prepare?.(page);
}

async function eachScreen(page: Page, check: (name: string) => Promise<void>): Promise<void> {
  for (const group of HOST_GROUPS) {
    await page.goto('about:blank');
    await openHost(page, '/host', group.params);
    for (const [i, screen] of group.screens.entries()) {
      await show(page, screen, i === 0);
      await check(screen.name);
    }
  }
}

for (const theme of THEMES) {
  test(`[R-A11Y-001][R-UX-078] no WCAG 2.1 AA violations on any professor screen or state in the ${theme} theme`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await eachScreen(page, async (name) => {
      await page.evaluate((t) => {
        document.documentElement.dataset['theme'] = t;
      }, theme);
      expect(await axeViolations(page), `${name} in ${theme}`).toEqual([]);
    });
  });
}

for (const vp of VIEWPORTS) {
  test(`[R-UX-027][R-UX-028][R-UX-029][R-UX-030][R-A11Y-013] professor screens: no overflow, clipped or wrapped labels, no axe violations at ${vp.name}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: vp.width, height: vp.height });
    await eachScreen(page, async (name) => {
      expect(await findLayoutProblems(page), `${name} layout`).toEqual([]);
      expect(await wrappedLabels(page), `${name} labels`).toEqual([]);
      expect(await axeViolations(page), `${name} axe`).toEqual([]);
    });
  });

  test(`[R-UX-023] professor screens: every interactive target is at least 44 px at ${vp.name}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: vp.width, height: vp.height });
    await eachScreen(page, async (name) => {
      expect(await smallTargets(page, 44), `${name} targets`).toEqual([]);
    });
  });
}

test('[R-A11Y-014] professor screens: 200% zoom at 1280 width has no clipping, overflow or violations', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await eachScreen(page, async (name) => {
    await page.evaluate(() => {
      document.documentElement.style.zoom = '2';
    });
    expect(await findLayoutProblems(page), name).toEqual([]);
    expect(await axeViolations(page), name).toEqual([]);
    await page.evaluate(() => {
      document.documentElement.style.zoom = '';
    });
  });
});
