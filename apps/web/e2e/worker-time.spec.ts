import { expect, test } from '@playwright/test';
import { openApp, S } from './helpers';

const ZONE = /PST|PDT/;

test.describe('device in Tokyo', () => {
  test.use({ timezoneId: 'Asia/Tokyo' });

  test('[R-UX-052] P-56: exams show the organization zone first and the device time second', async ({
    page,
  }) => {
    await openApp(page, '/exams');
    const card = page.locator('.sc-card').first();
    await expect(card).toContainText(ZONE);
    await expect(card.getByText(/ your time$/)).toBeVisible();
    // The first line is never the device's own zone.
    await expect(card).not.toContainText(/JST/);
  });

  test('[R-UX-052] P-56: my shifts show the second line too', async ({ page }) => {
    await openApp(page, '/slots');
    await expect(page.getByText(/ your time$/).first()).toBeVisible();
    await expect(page.locator('.sc-card').first()).toContainText(ZONE);
  });
});

test.describe('device in the same zone', () => {
  test.use({ timezoneId: 'America/Los_Angeles' });

  test('[R-UX-052] P-56: no second line when the device shows the same time', async ({ page }) => {
    await openApp(page, '/exams');
    await expect(page.locator('.sc-card').first()).toContainText(ZONE);
    await expect(page.getByText(/ your time$/)).toHaveCount(0);
  });
});

test.describe('device clock off by 5 minutes', () => {
  test('[R-UX-052] P-56: a device 5 minutes fast does not open check-in early', async ({
    page,
  }) => {
    // The exam is 33 minutes away by the server; the device thinks it is 28, inside the window.
    await openApp(page, '/checkin', 'mockScenario=soon&mockSkew=300000');
    await expect(page.getByText(S.checkin.empty)).toBeVisible();
    await expect(page.getByLabel(S.checkin.field)).toHaveCount(0);
  });

  test('[R-UX-052] P-56: with the clocks agreeing, check-in opens at 30 minutes', async ({
    page,
  }) => {
    await openApp(page, '/checkin');
    await expect(page.getByLabel(S.checkin.field)).toBeVisible();
  });

  test('[R-UX-052] P-56: a device 5 minutes slow keeps check-in closed until server time', async ({
    page,
  }) => {
    // The server says 33 minutes; the device, 5 minutes behind, would say 38. Both are closed.
    await openApp(page, '/checkin', 'mockScenario=soon&mockSkew=-300000');
    await expect(page.getByText(S.checkin.empty)).toBeVisible();
  });
});

test('[R-UX-052] P-56: the .ics file carries the organization zone', async ({ page }) => {
  await openApp(page, '/slots');
  await page.getByRole('button', { name: 'Add to calendar: Quiz, CS 107' }).click();
  const href = await page.getByRole('link', { name: S.calendar.ics }).getAttribute('href');
  const text = await page.evaluate(async (h) => (await fetch(h ?? '')).text(), href);
  expect(text).toMatch(/DTSTART;TZID=America\/Los_Angeles:\d{8}T\d{6}/);
  expect(text).toMatch(/DTEND;TZID=America\/Los_Angeles:\d{8}T\d{6}/);
  expect(text).toContain('BEGIN:VTIMEZONE');
  expect(text).toMatch(/DTSTAMP:\d{8}T\d{6}Z/);
});
