import { expect, test, type Page } from '@playwright/test';
import { goTo, openApp, S } from './helpers';

/** A camera and a QR reader that are only pretend: the page reads whatever `__qr` holds. */
async function fakeCamera(page: Page, options: { qr?: string; deny?: boolean } = {}) {
  await page.addInitScript((o) => {
    const w = window as unknown as Record<string, unknown>;
    w['BarcodeDetector'] = class {
      detect() {
        return Promise.resolve(o.qr === undefined ? [] : [{ rawValue: o.qr }]);
      }
    };
    navigator.mediaDevices.getUserMedia = () => {
      if (o.deny === true) return Promise.reject(new DOMException('no', 'NotAllowedError'));
      const canvas = document.createElement('canvas');
      canvas.width = 32;
      canvas.height = 32;
      canvas.getContext('2d')?.fillRect(0, 0, 32, 32);
      return Promise.resolve(canvas.captureStream());
    };
  }, options);
}

const PIN = (page: Page) => page.getByLabel(S.checkin.field);

test('P-47: Scan code reads the QR and checks the person in', async ({ page }) => {
  await fakeCamera(page, { qr: '482913' });
  await openApp(page, '/checkin');
  await page.getByRole('button', { name: S.checkin.scan }).click();
  await expect(
    page.getByRole('status').filter({ hasText: 'You are checked in for' }),
  ).toBeVisible();
});

test('P-47: Enter code instead opens the PIN input, and the PIN checks in', async ({ page }) => {
  await fakeCamera(page);
  await openApp(page, '/checkin');
  await page.getByRole('button', { name: S.checkin.scan }).click();
  await expect(PIN(page)).toHaveCount(0);
  await page.getByRole('button', { name: S.checkin.enterInstead }).click();
  await expect(PIN(page)).toBeVisible();
  await PIN(page).fill('482913');
  await page.getByRole('button', { name: S.checkin.button }).click();
  await expect(
    page.getByRole('status').filter({ hasText: 'You are checked in for' }),
  ).toBeVisible();
});

test('P-47: a denied camera switches to the PIN input with a short message', async ({ page }) => {
  await fakeCamera(page, { deny: true });
  await openApp(page, '/checkin');
  await page.getByRole('button', { name: S.checkin.scan }).click();
  await expect(page.getByText(S.checkin.scanDenied)).toBeVisible();
  await expect(PIN(page)).toBeVisible();
});

test('P-47: no code in 15 seconds switches to the PIN input', async ({ page }) => {
  await page.clock.install();
  await fakeCamera(page);
  await openApp(page, '/checkin');
  await page.getByRole('button', { name: S.checkin.scan }).click();
  await expect(page.getByText(S.checkin.scanning)).toBeVisible();
  await page.clock.fastForward(14_000);
  await expect(page.getByText(S.checkin.scanning)).toBeVisible();
  await page.clock.fastForward(2_000);
  await expect(page.getByText(S.checkin.scanTimeout)).toBeVisible();
  await expect(PIN(page)).toBeVisible();
});

test('P-47: a browser that cannot scan still reaches the PIN input at once', async ({ page }) => {
  await openApp(page, '/checkin');
  await page.getByRole('button', { name: S.checkin.scan }).click();
  await expect(page.getByText(S.checkin.scanUnsupported)).toBeVisible();
  await expect(PIN(page)).toBeVisible();
});

test('P-46: Add to calendar offers four options, one line about a one-time copy, and no personal text', async ({
  page,
}) => {
  await openApp(page, '/slots');
  await page.getByRole('button', { name: 'Add to calendar: Quiz, CS 107' }).click();
  const sheet = page.getByRole('region', { name: 'Add Quiz, CS 107 to your calendar' });
  await expect(sheet).toHaveClass(/sc-glass/);
  await expect(sheet.getByRole('link')).toHaveText([
    S.calendar.google,
    S.calendar.apple,
    S.calendar.outlook,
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

test('P-46: the .ics file holds only the class, the exam, the room and the times', async ({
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

test('P-46: a held or requested slot has no Add to calendar button', async ({ page }) => {
  await openApp(page, '/slots', 'mockScenario=moved');
  await expect(page.getByRole('button', { name: /Add to calendar: Midterm, CS 210/ })).toHaveCount(
    0,
  );
  await expect(page.getByRole('button', { name: /Add to calendar: Quiz, CS 107/ })).toHaveCount(1);
});

test('P-46: the feed screen has one-tap subscribe for Google, Apple and Outlook', async ({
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
  await expect(page.getByRole('link', { name: S.calendar.subscribeOutlook })).toHaveAttribute(
    'href',
    /^https:\/\/outlook\.live\.com\/calendar\/0\/addfromweb\?url=https/,
  );
});

test('P-48: each claimed slot shows its punch note, helper line and a Copy button with a toast', async ({
  page,
  context,
}) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await openApp(page, '/slots');
  const c = page.getByRole('article', { name: 'Quiz, CS 107' });
  const note = c.locator('.app-url');
  await expect(note).toHaveText(
    /^Proctoring: CS 107 Quiz, [A-Z][a-z]{2} [A-Z][a-z]{2} \d{1,2} \(scheduled \d\d:\d\d–\d\d:\d\d\)$/,
  );
  await expect(c.getByText(S.punch.help)).toBeVisible();
  await c.getByRole('button', { name: 'Copy punch note: Quiz, CS 107' }).click();
  await expect(c.getByText(S.punch.copied, { exact: true })).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(await note.innerText());
});

test("P-48: My hours lists this week's punch notes with one helper line", async ({ page }) => {
  await openApp(page, '/hours');
  await expect(page.getByRole('heading', { name: S.punch.title })).toBeVisible();
  await expect(page.locator('.app-url').first()).toHaveText(/^Proctoring: CS \d+ /);
  await expect(page.getByText(S.punch.help)).toHaveCount(1);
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
