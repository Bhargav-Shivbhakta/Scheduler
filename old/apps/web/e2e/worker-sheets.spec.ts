import { expect, test } from '@playwright/test';
import { openApp } from './helpers';
import { CASES } from './sheet-cases';

for (const c of CASES) {
  test(`[R-UX-046] T-57: the ${c.name} sheet takes focus, keeps it, and gives it back`, async ({
    page,
  }) => {
    await openApp(page, c.hash, c.params);
    const trigger = c.trigger(page);
    await trigger.click();
    const sheet = page.getByRole('dialog', { name: c.title });
    // The title is the sheet's name, so it is announced when focus moves in.
    await expect(sheet).toBeVisible();
    await expect(sheet).toHaveAttribute('aria-modal', 'true');
    await expect(sheet.getByRole('heading', { name: c.title })).toBeFocused();
    for (let i = 0; i < 12; i++) {
      await page.keyboard.press('Tab');
      expect(await sheet.evaluate((el) => el.contains(document.activeElement))).toBe(true);
    }
    for (let i = 0; i < 12; i++) {
      await page.keyboard.press('Shift+Tab');
      expect(await sheet.evaluate((el) => el.contains(document.activeElement))).toBe(true);
    }
    await page.keyboard.press('Escape');
    await expect(sheet).toHaveCount(0);
    await expect(trigger).toBeFocused();
  });

  test(`[R-UX-047] T-57: the ${c.name} sheet is glass outside and solid under its content`, async ({
    page,
  }) => {
    await openApp(page, c.hash, c.params);
    await c.trigger(page).click();
    const sheet = page.getByRole('dialog', { name: c.title });
    await expect(sheet).toHaveClass(/sc-glass/);
    const body = sheet.locator('.app-sheet__body');
    await expect(body).toHaveCount(1);
    const style = await body.evaluate((el) => {
      const s = getComputedStyle(el);
      return { blur: s.backdropFilter, bg: s.backgroundColor };
    });
    expect(style.blur === 'none' || style.blur === '').toBe(true);
    expect(style.bg).not.toBe('rgba(0, 0, 0, 0)');
    // Every control and all the text are inside the solid part, none beside it.
    const outside = await sheet.evaluate(
      (el) => el.querySelectorAll(':scope > :not(h2):not(.app-sheet__body)').length,
    );
    expect(outside).toBe(0);
  });
}
