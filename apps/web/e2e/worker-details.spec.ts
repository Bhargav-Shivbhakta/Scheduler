import { expect, test } from '@playwright/test';
import { card, claimIn, goTo, openApp, S } from './helpers';

test('open-exam cards carry no Open badge, while My slots keeps its badges', async ({ page }) => {
  await openApp(page, '/exams');
  await expect(card(page, 'Midterm 2, CS 160')).toBeVisible();
  await expect(page.locator('.sc-badge')).toHaveCount(0);
  await goTo(page, '/slots');
  await expect(page.locator('.sc-badge', { hasText: 'Assigned' }).first()).toBeVisible();
});

test('each card shows a pin, the building and room, and a Map link that opens a new tab', async ({
  page,
}) => {
  await openApp(page, '/exams');
  const c = card(page, 'Midterm 2, CS 160');
  await expect(c.getByText('Gateway Center · GMCS 333')).toBeVisible();
  await expect(c.locator('.sc-card__place svg').first()).toBeVisible();
  const map = c.getByRole('link', { name: 'Map of Gateway Center' });
  await expect(map).toHaveText(S.exams.map);
  await expect(map).toHaveAttribute('target', '_blank');
  await expect(map).toHaveAttribute('rel', /noopener/);
  await expect(map).toHaveAttribute('href', /^https:\/\/maps\.example\.invalid\//);
});

test('the exam from a notification link shows the same place and Map link', async ({ page }) => {
  await openApp(page, '/exams/e1');
  await expect(page.getByText('Gateway Center · GMCS 333')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Map of Gateway Center' })).toBeVisible();
});

test('a course has a chip with its code and the same colour slot on every screen', async ({
  page,
}) => {
  await openApp(page, '/exams', 'mockScenario=moved');
  const exam = card(page, 'Midterm, CS 210');
  await expect(exam.locator('.sc-chip')).toHaveText('CS 210');
  const tone = await exam.getAttribute('data-course');
  expect(tone).toMatch(/^[1-8]$/);
  await goTo(page, '/slots');
  const mine = card(page, 'Midterm, CS 210');
  await expect(mine.locator('.sc-chip')).toHaveText('CS 210');
  await expect(mine).toHaveAttribute('data-course', tone ?? '');
});

test('the course stripe is drawn and never replaces the written course code', async ({ page }) => {
  await openApp(page, '/exams');
  const c = card(page, 'Midterm 2, CS 160');
  const stripe = await c.evaluate((el) => getComputedStyle(el).borderLeftWidth);
  expect(stripe).toBe('4px');
  await expect(c.getByText('CS 160').first()).toBeVisible();
});

test('sheets, the top bar and the desktop sidebar use the glass surface; no flat sheet remains', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await openApp(page, '/slots');
  await expect(page.locator('header.sc-glass')).toBeVisible();
  await expect(page.locator('aside.app-sidebar.sc-glass')).toBeVisible();
  await page.getByRole('button', { name: 'Drop this slot: Quiz, CS 107' }).click();
  await expect(page.getByRole('dialog', { name: /Drop Quiz, CS 107/ })).toHaveClass(/sc-glass/);
  await goTo(page, '/exams');
  await claimIn(page, 'Midterm 1, CS 150').click();
  await expect(page.getByRole('dialog', { name: /Ask for approval/ })).toHaveClass(/sc-glass/);
  await expect(page.locator('.app-sheet:not(.sc-glass)')).toHaveCount(0);
});

test('every tab has a Lucide icon drawn in the text colour and a one-word label', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openApp(page, '/exams');
  const tabs = page.locator('.sc-tabbar a');
  await expect(tabs).toHaveText([S.nav.exams, S.nav.slots, S.nav.checkin, S.nav.hours, S.nav.more]);
  for (const tab of await tabs.all()) {
    await expect(tab.locator('svg')).toHaveCount(1);
    expect(
      await tab.evaluate((a) => {
        const svg = a.querySelector('svg');
        return svg === null ? '' : getComputedStyle(svg).stroke;
      }),
    ).toBe(await tab.evaluate((a) => getComputedStyle(a).color));
  }
});

test('a success notice uses the status colour, never the brand colour', async ({ page }) => {
  await openApp(page, '/exams', 'mockOrg=sdsu');
  await claimIn(page, 'Midterm 2, CS 160').click();
  const notice = page.getByRole('status').filter({ hasText: 'You claimed' });
  await expect(notice).toBeVisible();
  const colours = await page.evaluate(() => {
    const probe = (name: string) => {
      const el = document.createElement('i');
      el.style.color = `var(${name})`;
      document.body.append(el);
      const value = getComputedStyle(el).color;
      el.remove();
      return value;
    };
    const n = document.querySelector('.app-notice--ok') as HTMLElement;
    return [getComputedStyle(n).borderTopColor, probe('--success'), probe('--accent')];
  });
  expect(colours[0]).toBe(colours[1]);
  expect(colours[0]).not.toBe(colours[2]);
});

test('the menu options carry icons next to their words', async ({ page }) => {
  await openApp(page, '/more');
  for (const name of [S.more.busy, S.more.prefs, S.more.calendar, S.legal.privacy]) {
    await expect(page.getByRole('link', { name }).locator('svg')).toHaveCount(1);
  }
  await expect(page.getByRole('button', { name: S.signin.signOut }).locator('svg')).toHaveCount(1);
});
