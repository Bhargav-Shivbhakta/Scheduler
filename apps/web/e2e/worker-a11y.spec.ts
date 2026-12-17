import { expect, test, type Page } from '@playwright/test';
import { openApp, S } from './helpers';

/** The name a screen reader would speak for the focused element. */
async function focusedName(page: Page): Promise<string> {
  return page.evaluate(() => {
    const el = document.activeElement as HTMLElement | null;
    if (el === null) return '';
    return el.getAttribute('aria-label') ?? (el.textContent ?? '').trim();
  });
}

/** Starts at the skip link, the first stop on every screen, then presses Tab `count` times. */
async function tabOrder(page: Page, count: number): Promise<string[]> {
  await page.locator('.app-skip').focus();
  const names: string[] = [await focusedName(page)];
  for (let i = 0; i < count; i += 1) {
    await page.keyboard.press('Tab');
    names.push(await focusedName(page));
  }
  return names;
}

test('keyboard focus order on a wide screen: skip link, menu, filters, then the first card top to bottom', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await openApp(page, '/exams');
  const order = await tabOrder(page, 11);
  expect(order).toEqual([
    S.app.skip,
    S.nav.exams,
    S.nav.slots,
    S.nav.checkin,
    S.nav.hours,
    S.nav.more,
    S.filters.all,
    'Computer Science',
    'Mathematics',
    'Statistics',
    'Map of Gateway Center',
    'Claim a spot in Midterm 2, CS 160',
  ]);
});

test('keyboard focus order on a phone: content first, the tab bar last, no trap', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openApp(page, '/exams');
  const total = await page.evaluate(
    () =>
      Array.from(
        document.querySelectorAll('a[href], button:not([disabled]), input, select'),
      ).filter((e) => e.getClientRects().length > 0).length,
  );
  const order = await tabOrder(page, total - 1);
  expect(order[0]).toBe(S.app.skip);
  expect(order.slice(-5)).toEqual([
    S.nav.exams,
    S.nav.slots,
    S.nav.checkin,
    S.nav.hours,
    S.nav.more,
  ]);
  expect(order.indexOf('Map of Gateway Center')).toBeLessThan(
    order.indexOf('Claim a spot in Midterm 2, CS 160'),
  );
});

test('moving between screens moves focus to the page content, so a keyboard user starts there', async ({
  page,
}) => {
  await openApp(page, '/exams');
  await page.getByRole('link', { name: S.nav.slots }).first().click();
  await expect(page.locator('main')).toBeFocused();
});

test('reduced motion: no transition or animation runs anywhere, including on a sheet', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openApp(page, '/slots');
  await page.getByRole('button', { name: 'Drop this slot: Quiz, CS 107' }).click();
  const moving = await page.evaluate(
    () =>
      Array.from(document.querySelectorAll('*')).filter((e) => {
        const s = getComputedStyle(e);
        const zero = (v: string) => v.split(',').every((x) => parseFloat(x) === 0);
        return !zero(s.transitionDuration) || !zero(s.animationDuration);
      }).length,
  );
  expect(moving).toBe(0);
  const scroll = await page.evaluate(
    () => getComputedStyle(document.documentElement).scrollBehavior,
  );
  expect(scroll).not.toBe('smooth');
});
