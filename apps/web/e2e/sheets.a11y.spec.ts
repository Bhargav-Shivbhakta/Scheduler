import { expect, test } from '@playwright/test';
import { axeViolations } from './layout-checks';
import { openApp } from './helpers';
import { CASES } from './sheet-cases';

for (const c of CASES) {
  test(`[R-UX-046][R-UX-047] the ${c.name} sheet is a named modal dialog with no WCAG 2.1 AA violations`, async ({
    page,
  }) => {
    await openApp(page, c.hash, c.params);
    await c.trigger(page).click();
    const sheet = page.getByRole('dialog', { name: c.title });
    await expect(sheet).toHaveAttribute('aria-modal', 'true');
    await expect(sheet.getByRole('heading', { name: c.title })).toBeFocused();
    expect(await axeViolations(page)).toEqual([]);
  });
}
