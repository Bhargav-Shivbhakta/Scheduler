import { expect, test } from '@playwright/test';
import { failNext, goTo, openApp, S } from './helpers';

test('required notices are always on and cannot be switched off', async ({ page }) => {
  await openApp(page, '/prefs');
  for (const label of [
    'examChanged',
    'shiftReleased',
    'overCapDecision',
    'allocationChange',
    'checkinRecords',
    'accessChange',
    'urgentStaffing',
  ] as const) {
    const box = page.getByRole('checkbox', { name: S.prefs.types[label] });
    await expect(box).toBeChecked();
    await expect(box).toBeDisabled();
  }
  await expect(page.getByText(S.prefs.requiredNote).first()).toBeVisible();
});

test('optional types can be switched off and on, and the choice is saved', async ({ page }) => {
  await openApp(page, '/prefs');
  const box = page.getByRole('checkbox', { name: S.prefs.types.weeklySummary });
  await expect(box).toBeChecked();
  await box.uncheck();
  await expect(page.getByRole('status').filter({ hasText: S.prefs.saved })).toBeVisible();
  await goTo(page, '/more');
  await goTo(page, '/prefs');
  await expect(page.getByRole('checkbox', { name: S.prefs.types.weeklySummary })).not.toBeChecked();
  await page.getByRole('checkbox', { name: S.prefs.types.weeklySummary }).check();
  await expect(page.getByRole('checkbox', { name: S.prefs.types.weeklySummary })).toBeChecked();
});

test('a refused save shows its sentence', async ({ page }) => {
  await openApp(page, '/prefs');
  await failNext(page, 'prefs.update', 'NOT_AUTHORIZED');
  await page.getByRole('checkbox', { name: S.prefs.types.slotsOpen }).click();
  await expect(page.getByRole('alert')).toHaveText(S.errors.NOT_AUTHORIZED);
  await expect(page.getByRole('checkbox', { name: S.prefs.types.slotsOpen })).toBeChecked();
});

test('push permission is asked only after an explicit tap', async ({ page }) => {
  await page.addInitScript(() => {
    const w = window as unknown as { __asked: number };
    w.__asked = 0;
    const fake = {
      permission: 'default',
      requestPermission: () => {
        w.__asked += 1;
        fake.permission = 'granted';
        return Promise.resolve('granted');
      },
    };
    Object.defineProperty(window, 'Notification', { value: fake, configurable: true });
  });
  await openApp(page, '/prefs');
  await goTo(page, '/exams');
  await goTo(page, '/prefs');
  expect(await page.evaluate(() => (window as unknown as { __asked: number }).__asked)).toBe(0);
  await page.getByRole('button', { name: S.prefs.pushButton }).click();
  await expect(page.getByText(S.prefs.pushGranted)).toBeVisible();
  expect(await page.evaluate(() => (window as unknown as { __asked: number }).__asked)).toBe(1);
});

test('blocked push is explained', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'Notification', {
      value: { permission: 'denied' },
      configurable: true,
    });
  });
  await openApp(page, '/prefs');
  await expect(page.getByText(S.prefs.pushDenied)).toBeVisible();
  await expect(page.getByRole('button', { name: S.prefs.pushButton })).toHaveCount(0);
});

test('creates a private link shown once, and revokes it', async ({ page }) => {
  await openApp(page, '/calendar');
  await expect(page.getByText(S.calendar.none)).toBeVisible();
  await expect(page.getByRole('button', { name: S.calendar.revoke })).toHaveCount(0);
  await page.getByRole('button', { name: S.calendar.create }).click();
  const link = page.locator('.app-url');
  await expect(link).toContainText('/ics/');
  await expect(page.getByText(S.calendar.urlNote)).toBeVisible();
  const first = await link.textContent();
  await page.getByRole('button', { name: S.calendar.rotate }).click();
  await expect(link).not.toHaveText(first ?? '');
  await page.getByRole('button', { name: S.calendar.revoke }).click();
  await expect(page.getByRole('status').filter({ hasText: S.calendar.revoked })).toBeVisible();
  await expect(link).toHaveCount(0);
  await expect(page.getByText(S.calendar.none)).toBeVisible();
});

test('the link is not kept after leaving the screen, and is never logged', async ({ page }) => {
  const logs: string[] = [];
  page.on('console', (m) => logs.push(m.text()));
  await openApp(page, '/calendar');
  await page.getByRole('button', { name: S.calendar.create }).click();
  const url = (await page.locator('.app-url').textContent()) ?? '';
  await goTo(page, '/more');
  await goTo(page, '/calendar');
  await expect(page.locator('.app-url')).toHaveCount(0);
  await expect(page.getByText(S.calendar.active)).toBeVisible();
  const token = url.split('/ics/')[1] ?? 'x';
  expect(logs.join('\n')).not.toContain(token);
  expect(
    await page.evaluate(() => JSON.stringify([{ ...localStorage }, { ...sessionStorage }])),
  ).not.toContain(token);
});

test('copy puts the link on the clipboard', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await openApp(page, '/calendar');
  await page.getByRole('button', { name: S.calendar.create }).click();
  await page.getByRole('button', { name: S.calendar.copy }).click();
  await expect(page.getByRole('status').filter({ hasText: S.calendar.copied })).toBeVisible();
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  expect(copied).toBe(await page.locator('.app-url').textContent());
});
