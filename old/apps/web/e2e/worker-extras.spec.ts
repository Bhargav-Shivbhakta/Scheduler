import { expect, test } from '@playwright/test';
import { goTo, openApp, S } from './helpers';

test('[R-UX-044] P-46: Add to calendar offers four options, one line about a one-time copy, and no personal text', async ({
  page,
}) => {
  await openApp(page, '/slots');
  await page.getByRole('button', { name: 'Add to calendar: Quiz, CS 107' }).click();
  const sheet = page.getByRole('dialog', { name: 'Add Quiz, CS 107 to your calendar' });
  await expect(sheet).toHaveClass(/sc-glass/);
  await expect(sheet.getByRole('link')).toHaveText([
    S.calendar.google,
    S.calendar.apple,
    S.calendar.outlook,
    S.calendar.outlookCom,
    S.calendar.ics,
  ]);
  await expect(sheet.getByText(S.calendar.oneTime)).toBeVisible();
  const google = new URL(
    (await sheet.getByRole('link', { name: S.calendar.google }).getAttribute('href')) ?? '',
  );
  expect(google.host).toBe('calendar.google.com');
  expect(google.searchParams.get('text')).toBe('Proctoring: CS 107 Quiz');
  expect(google.searchParams.get('location')).toBe('GMCS 333');
  const download = sheet.getByRole('link', { name: S.calendar.ics });
  await expect(download).toHaveAttribute('download', 'exam.ics');
  await expect(download).toHaveAttribute('href', /^blob:/);
  await sheet.getByRole('button', { name: S.calendar.close }).click();
  await expect(sheet).toHaveCount(0);
});

test('[R-UX-044] P-46: the .ics file holds only the class, the exam, the room and the times', async ({
  page,
}) => {
  await openApp(page, '/slots');
  await page.getByRole('button', { name: 'Add to calendar: Quiz, CS 107' }).click();
  const href = await page.getByRole('link', { name: S.calendar.ics }).getAttribute('href');
  const text = await page.evaluate(async (h) => (await fetch(h ?? '')).text(), href);
  expect(text).toContain('SUMMARY:Proctoring: CS 107 Quiz');
  expect(text).toContain('LOCATION:GMCS 333');
  expect(text).not.toMatch(/DESCRIPTION|ATTENDEE|ORGANIZER|orgs\//);
});

test('[R-UX-044] P-46: a held or requested slot has no Add to calendar button', async ({
  page,
}) => {
  await openApp(page, '/slots', 'mockScenario=moved');
  await expect(page.getByRole('button', { name: /Add to calendar: Midterm, CS 210/ })).toHaveCount(
    0,
  );
  await expect(page.getByRole('button', { name: /Add to calendar: Quiz, CS 107/ })).toHaveCount(1);
});

test('[R-UX-044] P-46: the feed screen has one-tap subscribe for Google, Apple and Outlook', async ({
  page,
}) => {
  await openApp(page, '/calendar');
  await expect(page.getByText(S.calendar.subscribeTitle)).toHaveCount(0);
  await page.getByRole('button', { name: S.calendar.create }).click();
  const apple = page.getByRole('link', { name: S.calendar.subscribeApple });
  await expect(apple).toHaveAttribute('href', /^webcal:\/\//);
  await expect(page.getByRole('link', { name: S.calendar.subscribeGoogle })).toHaveAttribute(
    'href',
    /^https:\/\/calendar\.google\.com\/calendar\/r\?cid=webcal/,
  );
  await expect(
    page.getByRole('link', { name: S.calendar.subscribeOutlook, exact: true }),
  ).toHaveAttribute('href', /^https:\/\/outlook\.office\.com\/calendar\/0\/addfromweb\?url=https/);
  await expect(page.getByRole('link', { name: S.calendar.subscribeOutlookCom })).toHaveAttribute(
    'href',
    /^https:\/\/outlook\.live\.com\/calendar\/0\/addfromweb\?url=https/,
  );
});

test('[R-UX-048] P-48: each claimed slot shows its punch note, helper line and a Copy button with a toast', async ({
  page,
  context,
}) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await openApp(page, '/slots');
  const c = page.getByRole('article', { name: 'Quiz, CS 107' });
  const note = c.locator('.app-url');
  await expect(note).toHaveText(
    /^Proctoring: CS 107 Quiz, [A-Z][a-z]{2} [A-Z][a-z]{2} \d{1,2} \(scheduled \d\d:\d\d–(?:[A-Z][a-z]{2} [A-Z][a-z]{2} \d{1,2}, )?\d\d:\d\d [A-Z]{3}\)$/,
  );
  await expect(c.getByText(S.punch.help)).toBeVisible();
  await c.getByRole('button', { name: 'Copy punch note: Quiz, CS 107' }).click();
  await expect(c.getByText(S.punch.copied, { exact: true })).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(await note.innerText());
});

test("[R-UX-048] P-48: My hours lists this week's punch notes, each with its own helper line", async ({
  page,
}) => {
  await openApp(page, '/hours');
  await expect(page.getByRole('heading', { name: S.punch.title })).toBeVisible();
  await expect(page.locator('.app-url').first()).toHaveText(/^Proctoring: CS \d+ /);
  const copies = page.getByRole('button', { name: /^Copy punch note: / });
  const count = await copies.count();
  expect(count).toBeGreaterThan(0);
  await expect(page.getByText(S.punch.help, { exact: true })).toHaveCount(count);
  for (let i = 0; i < count; i++) {
    await expect(copies.nth(i)).toHaveAccessibleDescription(S.punch.help);
  }
});

test('L10-9: a signed-in start with push allowed registers the device again, once per start', async ({
  page,
  context,
}) => {
  await context.grantPermissions(['notifications'], { origin: 'http://localhost:4173' });
  // Headless Chromium reports 'denied' here even when the permission is granted.
  await page.addInitScript(() =>
    Object.defineProperty(Notification, 'permission', { get: () => 'granted' }),
  );
  await openApp(page, '/exams');
  const count = () =>
    page.evaluate(
      () =>
        (window as unknown as { __schedulerMock: { state: { deviceRegistrations: number } } })
          .__schedulerMock.state.deviceRegistrations,
    );
  await expect.poll(count).toBe(1);
  await goTo(page, '/more');
  await goTo(page, '/exams');
  expect(await count()).toBe(1);
});

test('L10-9: with push not allowed, nothing is registered and nothing is asked', async ({
  page,
}) => {
  await openApp(page, '/exams');
  await page.waitForTimeout(500);
  const state = await page.evaluate(() => ({
    count: (window as unknown as { __schedulerMock: { state: { deviceRegistrations: number } } })
      .__schedulerMock.state.deviceRegistrations,
    permission: Notification.permission,
  }));
  expect(state.count).toBe(0);
  expect(state.permission).not.toBe('granted');
});
