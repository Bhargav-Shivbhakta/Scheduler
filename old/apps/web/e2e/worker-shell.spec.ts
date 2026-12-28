import { expect, test } from '@playwright/test';
import { openApp, S } from './helpers';

test('[R-UX-012] the product theme is the default and a university gets its own theme', async ({
  page,
}) => {
  await openApp(page, '/exams', 'mockOrg=default');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await page.goto('/?mockOrg=sdsu#/more');
  await page.getByRole('button', { name: S.signin.button }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'sdsu-light');
  await page.getByRole('button', { name: S.more.themeDark }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'sdsu-dark');
  await page.reload();
  await page.getByRole('button', { name: S.signin.button }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'sdsu-dark');
});

test('[R-UX-012] a theme changes the accent colour and nothing about layout', async ({ page }) => {
  await openApp(page, '/exams', 'mockOrg=default');
  const accent = () =>
    page.evaluate(() =>
      getComputedStyle(document.documentElement).getPropertyValue('--accent').trim(),
    );
  const radius = () =>
    page.evaluate(() =>
      getComputedStyle(document.documentElement).getPropertyValue('--radius-lg').trim(),
    );
  const pine = await accent();
  const r1 = await radius();
  await page.evaluate(() => {
    document.documentElement.dataset['theme'] = 'sdsu-light';
  });
  expect(await accent()).not.toBe(pine);
  expect(await radius()).toBe(r1);
});

test('[R-UX-015] no university logo or image is shown; the university is named in plain type', async ({
  page,
}) => {
  await openApp(page, '/exams');
  await expect(page.locator('img, svg image, picture')).toHaveCount(0);
  await page.setViewportSize({ width: 1366, height: 768 });
  await expect(page.getByText('San Diego State University')).toBeVisible();
});

test('one h1 per screen, a main landmark, and focus moves to the content on navigation', async ({
  page,
}) => {
  await openApp(page, '/exams');
  for (const [label, title] of [
    [S.nav.slots, S.slots.title],
    [S.nav.checkin, S.checkin.title],
    [S.nav.hours, S.hours.title],
    [S.nav.more, S.more.title],
  ]) {
    await page.getByRole('link', { name: label }).first().click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(title as string);
    await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
    await expect(page.getByRole('main')).toBeFocused();
  }
});

test('the current tab is marked, and sub-pages keep More marked', async ({ page }) => {
  await openApp(page, '/busy');
  await expect(page.getByRole('link', { name: S.nav.more }).first()).toHaveAttribute(
    'aria-current',
    'page',
  );
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(S.busy.title);
});

test('the skip link moves focus to the content', async ({ page }) => {
  await openApp(page, '/exams');
  await page.keyboard.press('Tab');
  await expect(page.getByRole('link', { name: S.app.skip })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('main')).toBeFocused();
});

test('going offline shows a sentence and coming back removes it', async ({ page, context }) => {
  await openApp(page, '/exams');
  await context.setOffline(true);
  await expect(page.getByRole('alert').filter({ hasText: S.app.offline })).toBeVisible();
  await context.setOffline(false);
  await expect(page.getByText(S.app.offline)).toHaveCount(0);
});

test('[R-UX-024][R-UX-037] installable on iPhone and Android: manifest, icons, Home Screen tags, safe areas', async ({
  page,
  request,
}) => {
  await page.goto('/');
  const manifestHref = await page.locator('link[rel=manifest]').getAttribute('href');
  const manifest = (await (await request.get(manifestHref ?? '/manifest.webmanifest')).json()) as {
    display: string;
    icons: { sizes: string; purpose?: string }[];
  };
  expect(manifest.display).toBe('standalone');
  expect(manifest.icons.some((i) => i.sizes === '192x192')).toBe(true);
  expect(manifest.icons.some((i) => i.sizes === '512x512' && i.purpose === 'maskable')).toBe(true);
  await expect(page.locator('meta[name=apple-mobile-web-app-capable]')).toHaveAttribute(
    'content',
    'yes',
  );
  await expect(page.locator('link[rel=apple-touch-icon]')).toHaveCount(1);
  await expect(page.locator('meta[name=viewport]')).toHaveAttribute(
    'content',
    /viewport-fit=cover/,
  );
  await openApp(page, '/exams');
  const usesInsets = await page.evaluate(() =>
    Array.from(document.styleSheets).some((sheet) =>
      Array.from(sheet.cssRules).some(
        (r) => r.cssText.includes('safe-area-inset-bottom') && r.cssText.includes('.sc-tabbar'),
      ),
    ),
  );
  expect(usesInsets).toBe(true);
});

test('the install help explains iPhone and Android', async ({ page }) => {
  await openApp(page, '/more');
  await expect(page.getByText(S.more.installIos)).toBeVisible();
  await expect(page.getByText(S.more.installAndroid)).toBeVisible();
});
